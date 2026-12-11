import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export class BrainOS {
  constructor({ dbPath = 'brain-os-v1.sqlite', noveltyThreshold = 1.0 } = {}) {
    if (!Number.isFinite(noveltyThreshold) || noveltyThreshold <= 0) {
      throw new TypeError('noveltyThreshold must be a positive finite number');
    }

    this.dbPath = dbPath === ':memory:' ? dbPath : resolve(dbPath);
    this.noveltyThreshold = noveltyThreshold;

    if (this.dbPath !== ':memory:') {
      mkdirSync(dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');

    this.db.exec([
      'CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS feature_stats (dimension INTEGER PRIMARY KEY, sample_count INTEGER NOT NULL, mean REAL NOT NULL, m2 REAL NOT NULL)',
      'CREATE TABLE IF NOT EXISTS concepts (id INTEGER PRIMARY KEY AUTOINCREMENT, centroid_json TEXT NOT NULL, sample_count INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS experiences (id INTEGER PRIMARY KEY AUTOINCREMENT, sequence_id TEXT NOT NULL, step INTEGER NOT NULL, features_json TEXT NOT NULL, concept_id INTEGER NOT NULL REFERENCES concepts(id), created_at TEXT NOT NULL, UNIQUE(sequence_id, step))',
      'CREATE TABLE IF NOT EXISTS transitions (from_concept INTEGER NOT NULL REFERENCES concepts(id), to_concept INTEGER NOT NULL REFERENCES concepts(id), transition_count INTEGER NOT NULL, PRIMARY KEY(from_concept, to_concept))',
      'CREATE TABLE IF NOT EXISTS sequence_state (sequence_id TEXT PRIMARY KEY, last_step INTEGER NOT NULL, last_concept INTEGER NOT NULL REFERENCES concepts(id))',
      'CREATE TABLE IF NOT EXISTS prediction_events (id INTEGER PRIMARY KEY AUTOINCREMENT, sequence_id TEXT NOT NULL, step INTEGER NOT NULL, predicted_concept INTEGER NOT NULL REFERENCES concepts(id), actual_concept INTEGER NOT NULL REFERENCES concepts(id), is_correct INTEGER NOT NULL, created_at TEXT NOT NULL)'
    ].join(';'));

    this.db.prepare('INSERT OR IGNORE INTO metadata(key, value) VALUES(?, ?)').run('schema_version', '1');
  }

  close() {
    this.db.close();
  }

  observe({ sequenceId, step, features }) {
    if (typeof sequenceId !== 'string' || sequenceId.trim().length === 0) {
      throw new TypeError('sequenceId must be a non-empty string');
    }
    if (!Number.isInteger(step) || step < 0) {
      throw new TypeError('step must be a non-negative integer');
    }
    if (!Array.isArray(features) || features.length === 0 ||
        features.some((value) => !Number.isFinite(value))) {
      throw new TypeError('features must be a non-empty array of finite numbers');
    }

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const dimensionRow = this.db.prepare(
        'SELECT value FROM metadata WHERE key = ?'
      ).get('feature_dimensions');

      if (dimensionRow && Number(dimensionRow.value) !== features.length) {
        throw new Error('Feature dimension changed; create a new model/database for a different input shape');
      }
      if (!dimensionRow) {
        this.db.prepare('INSERT INTO metadata(key, value) VALUES(?, ?)').run(
          'feature_dimensions',
          String(features.length)
        );
      }

      const previous = this.db.prepare(
        'SELECT last_step, last_concept FROM sequence_state WHERE sequence_id = ?'
      ).get(sequenceId);

      if (previous && step <= previous.last_step) {
        throw new Error('step must increase within each sequence');
      }

      const scales = this.#updateFeatureStatistics(features);
      const assignment = this.#assignConcept(features, scales);
      const previousConcept = previous ? Number(previous.last_concept) : null;

      let predictedConcept = null;
      if (previousConcept !== null) {
        const prediction = this.db.prepare(
          'SELECT to_concept FROM transitions WHERE from_concept = ? ORDER BY transition_count DESC, to_concept ASC LIMIT 1'
        ).get(previousConcept);

        if (prediction) {
          predictedConcept = Number(prediction.to_concept);
          this.db.prepare(
            'INSERT INTO prediction_events(sequence_id, step, predicted_concept, actual_concept, is_correct, created_at) VALUES(?, ?, ?, ?, ?, ?)'
          ).run(
            sequenceId,
            step,
            predictedConcept,
            assignment.conceptId,
            predictedConcept === assignment.conceptId ? 1 : 0,
            new Date().toISOString()
          );
        }

        this.db.prepare(
          'INSERT INTO transitions(from_concept, to_concept, transition_count) VALUES(?, ?, 1) ON CONFLICT(from_concept, to_concept) DO UPDATE SET transition_count = transition_count + 1'
        ).run(previousConcept, assignment.conceptId);
      }

      const now = new Date().toISOString();
      this.db.prepare(
        'INSERT INTO experiences(sequence_id, step, features_json, concept_id, created_at) VALUES(?, ?, ?, ?, ?)'
      ).run(sequenceId, step, JSON.stringify(features), assignment.conceptId, now);

      this.db.prepare(
        'INSERT INTO sequence_state(sequence_id, last_step, last_concept) VALUES(?, ?, ?) ON CONFLICT(sequence_id) DO UPDATE SET last_step = excluded.last_step, last_concept = excluded.last_concept'
      ).run(sequenceId, step, assignment.conceptId);

      this.db.exec('COMMIT');

      return {
        sequenceId,
        step,
        conceptId: assignment.conceptId,
        createdConcept: assignment.created,
        distance: assignment.distance,
        predictedConcept,
        predictionCorrect: predictedConcept === null ? null : predictedConcept === assignment.conceptId
      };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  summary() {
    const count = (sql) => Number(this.db.prepare(sql).get().count);
    const concepts = this.db.prepare(
      'SELECT id, centroid_json, sample_count FROM concepts ORDER BY id'
    ).all().map((row) => ({
      id: Number(row.id),
      centroid: JSON.parse(row.centroid_json),
      sampleCount: Number(row.sample_count)
    }));

    const prediction = this.db.prepare(
      'SELECT COUNT(*) AS total, COALESCE(SUM(is_correct), 0) AS correct FROM prediction_events'
    ).get();

    const totalPredictions = Number(prediction.total);
    const correctPredictions = Number(prediction.correct);

    return {
      experiences: count('SELECT COUNT(*) AS count FROM experiences'),
      concepts,
      transitions: count('SELECT COUNT(*) AS count FROM transitions'),
      predictions: {
        total: totalPredictions,
        correct: correctPredictions,
        accuracy: totalPredictions === 0 ? null : correctPredictions / totalPredictions
      }
    };
  }

  #updateFeatureStatistics(features) {
    const select = this.db.prepare(
      'SELECT sample_count, mean, m2 FROM feature_stats WHERE dimension = ?'
    );
    const insert = this.db.prepare(
      'INSERT INTO feature_stats(dimension, sample_count, mean, m2) VALUES(?, ?, ?, ?)'
    );
    const update = this.db.prepare(
      'UPDATE feature_stats SET sample_count = ?, mean = ?, m2 = ? WHERE dimension = ?'
    );

    return features.map((value, dimension) => {
      const row = select.get(dimension);
      if (!row) {
        insert.run(dimension, 1, value, 0);
        return 1;
      }

      const sampleCount = Number(row.sample_count) + 1;
      const delta = value - Number(row.mean);
      const mean = Number(row.mean) + delta / sampleCount;
      const m2 = Number(row.m2) + delta * (value - mean);
      update.run(sampleCount, mean, m2, dimension);

      const variance = sampleCount > 1 ? m2 / (sampleCount - 1) : 0;
      return Math.max(Math.sqrt(Math.max(variance, 0)), 1e-6);
    });
  }

  #assignConcept(features, scales) {
    const concepts = this.db.prepare(
      'SELECT id, centroid_json, sample_count FROM concepts ORDER BY id'
    ).all();

    let nearest = null;
    for (const row of concepts) {
      const centroid = JSON.parse(row.centroid_json);
      const distance = Math.sqrt(
        features.reduce((sum, value, index) => {
          const normalized = (value - centroid[index]) / scales[index];
          return sum + normalized * normalized;
        }, 0) / features.length
      );

      if (!nearest || distance < nearest.distance) {
        nearest = { id: Number(row.id), centroid, sampleCount: Number(row.sample_count), distance };
      }
    }

    const now = new Date().toISOString();
    if (!nearest || nearest.distance > this.noveltyThreshold) {
      const result = this.db.prepare(
        'INSERT INTO concepts(centroid_json, sample_count, created_at, updated_at) VALUES(?, 1, ?, ?)'
      ).run(JSON.stringify(features), now, now);

      return {
        conceptId: Number(result.lastInsertRowid),
        created: true,
        distance: nearest ? nearest.distance : null
      };
    }

    const updatedCentroid = nearest.centroid.map((value, index) =>
      value + (features[index] - value) / (nearest.sampleCount + 1)
    );

    this.db.prepare(
      'UPDATE concepts SET centroid_json = ?, sample_count = sample_count + 1, updated_at = ? WHERE id = ?'
    ).run(JSON.stringify(updatedCentroid), now, nearest.id);

    return {
      conceptId: nearest.id,
      created: false,
      distance: nearest.distance
    };
  }
}
