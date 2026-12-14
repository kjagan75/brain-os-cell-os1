import { KeyLockAgent } from './key-lock.mjs';
import { KeyLockTaskAdapter } from './task-adapter.mjs';

function targetTileAt(observation, action, store) {
  const delta = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }[action];
  const x = observation.position.x + delta[0];
  const y = observation.position.y + delta[1];
  if (x < 0 || y < 0 || x >= 7 || y >= 7) return '#';
  const visible = observation.grid[y][x];
  if (visible !== '?') return visible;
  return store.loadMap(observation.seed)[y][x];
}

class EpisodicMemoryModel {
  constructor(model, store, { minimumSupport = 2, minimumConfidence = 0.8, enabled = true } = {}) {
    this.model = model;
    this.store = store;
    this.minimumSupport = minimumSupport;
    this.minimumConfidence = minimumConfidence;
    this.enabled = enabled;
    this.contextQuery = store.db.prepare(`
      SELECT next_observation_json, observation_json
      FROM experiences
      WHERE target_tile = ? AND action = ?
        AND json_extract(observation_json, '$.hasKey') = ?
        AND json_extract(observation_json, '$.position.x') = ?
        AND json_extract(observation_json, '$.position.y') = ?
      ORDER BY id DESC LIMIT 20
    `);
  }

  predict(context) {
    const base = this.model.predict(context);
    if (base?.supported || !this.enabled || !context.position) return base;
    const rows = this.contextQuery.all(
      context.targetTile, context.action, context.hasKey ? 1 : 0,
      context.position.x, context.position.y
    );
    if (rows.length < this.minimumSupport) return base;
    const outcomes = new Map();
    for (const row of rows) {
      const before = JSON.parse(row.observation_json);
      const after = JSON.parse(row.next_observation_json);
      const key = [
        after.position.x - before.position.x,
        after.position.y - before.position.y,
        after.hasKey ? 1 : 0
      ].join('|');
      outcomes.set(key, (outcomes.get(key) ?? 0) + 1);
    }
    const ranked = [...outcomes.entries()].sort((left, right) => right[1] - left[1]);
    const [outcome, count] = ranked[0];
    const confidence = count / rows.length;
    if (confidence < this.minimumConfidence) return base;
    const [deltaX, deltaY, hasKey] = outcome.split('|');
    return {
      supported: true, source: 'episodic-memory',
      deltaX: Number(deltaX), deltaY: Number(deltaY),
      moved: Number(deltaX) !== 0 || Number(deltaY) !== 0,
      nextHasKey: hasKey === '1', confidence, support: rows.length
    };
  }

  learn(experience) { return this.model.learn(experience); }
  toRows() { return this.model.toRows(); }
  get contextCount() { return this.model.contextCount; }
}

export class CognitiveLoopAgent {
  constructor(databasePath, { retrievalEnabled = true, retrievalLimit = 5 } = {}) {
    this.agent = new KeyLockAgent(databasePath);
    this.store = this.agent.store;
    this.baseModel = this.agent.model;
    this.retrievalEnabled = retrievalEnabled;
    this.memoryModel = new EpisodicMemoryModel(this.baseModel, this.store, {
      enabled: retrievalEnabled
    });
    this.agent.model = this.memoryModel;
    this.retrievalLimit = retrievalLimit;
    this.store.db.exec(`
      CREATE TABLE IF NOT EXISTS cognitive_decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        seed INTEGER NOT NULL,
        step INTEGER NOT NULL,
        state_signature TEXT NOT NULL,
        retrieved_ids_json TEXT NOT NULL,
        prediction_json TEXT,
        action TEXT NOT NULL,
        observed_json TEXT NOT NULL,
        prediction_error REAL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_experiences_retrieval
      ON experiences(target_tile, action, seed, step);
      CREATE INDEX IF NOT EXISTS idx_cognitive_state
      ON cognitive_decisions(state_signature, id);
      CREATE TABLE IF NOT EXISTS prediction_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        decision_id INTEGER NOT NULL REFERENCES cognitive_decisions(id),
        prediction_source TEXT NOT NULL,
        confidence REAL,
        prediction_error REAL,
        matched INTEGER,
        predicted_json TEXT,
        observed_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_prediction_feedback_source
      ON prediction_feedback(prediction_source, id);
    `);
    this.insertDecision = this.store.db.prepare(`
      INSERT INTO cognitive_decisions
      (seed, step, state_signature, retrieved_ids_json, prediction_json, action, observed_json, prediction_error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.insertFeedback = this.store.db.prepare(`
      INSERT INTO prediction_feedback
      (decision_id, prediction_source, confidence, prediction_error, matched, predicted_json, observed_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    this.retrieveStatement = this.store.db.prepare(`
      SELECT id, seed, step, observation_json, action, target_tile, moved, next_observation_json
      FROM experiences
      WHERE target_tile = ? AND action = ?
        AND json_extract(observation_json, '$.hasKey') = ?
      ORDER BY id DESC LIMIT ?
    `);
  }

  retrieve(observation, action, targetTile) {
    if (!this.retrievalEnabled) return [];
    return this.retrieveStatement.all(targetTile, action, observation.hasKey ? 1 : 0, this.retrievalLimit)
      .filter(row => row.seed !== observation.seed || row.step !== observation.step);
  }

  cycle(environment, { adapter = new KeyLockTaskAdapter() } = {}) {
    const domainObservation = adapter.observe(environment);
    const observation = adapter.toPlannerObservation(domainObservation);
    this.store.rememberGrid(observation.seed, observation.grid);
    const path = this.agent.plan(observation);
    if (!path?.length) {
      return { acted: false, stopReason: 'no-supported-plan', observation };
    }
    const action = path[0];
    const targetTile = targetTileAt(observation, action, this.store);
    const prediction = this.agent.model.predict({
      targetTile, hasKey: observation.hasKey, action, position: observation.position
    });
    const retrieved = this.retrieve(observation, action, targetTile);
    const learningEnvironment = adapter.toLearningEnvironment(environment);
    const result = this.agent.actAndLearn(learningEnvironment, action);
    const predictionError = prediction?.supported
      ? Math.abs(prediction.deltaX - result.deltaX) +
        Math.abs(prediction.deltaY - result.deltaY) +
        (prediction.nextHasKey === result.observation.hasKey ? 0 : 1)
      : null;
    const stateSignature = [
      observation.position.x, observation.position.y,
      observation.hasKey ? 1 : 0, targetTile, action
    ].join('|');
    const provenance = {
      retrievedExperienceIds: retrieved.map(row => row.id),
      retrievalEnabled: this.retrievalEnabled,
      modelPrediction: prediction,
      selectedAction: action,
      observedOutcome: {
        deltaX: result.deltaX, deltaY: result.deltaY,
        nextHasKey: result.observation.hasKey, moved: result.moved
      },
      predictionError
    };
    const decision = this.insertDecision.run(
      observation.seed, observation.step, stateSignature,
      JSON.stringify(provenance.retrievedExperienceIds),
      prediction ? JSON.stringify(prediction) : null,
      action, JSON.stringify(provenance.observedOutcome), predictionError
    );
    const predictionSource = prediction?.source ?? 'transition-model';
    const predictionMatched = prediction?.supported ? Number(predictionError === 0) : null;
    this.insertFeedback.run(
      Number(decision.lastInsertRowid), predictionSource,
      prediction?.confidence ?? null, predictionError, predictionMatched,
      prediction ? JSON.stringify(prediction) : null,
      JSON.stringify(provenance.observedOutcome)
    );
    provenance.feedback = {
      source: predictionSource,
      evaluated: prediction?.supported === true,
      matched: prediction?.supported ? predictionError === 0 : null,
      error: predictionError
    };
    return {
      acted: true, action, targetTile, prediction, retrievedCount: retrieved.length,
      predictionError, provenance, observation: result.observation
    };
  }

  get decisionCount() {
    return this.store.db.prepare('SELECT COUNT(*) AS count FROM cognitive_decisions').get().count;
  }

  get retrievalCount() {
    return this.store.db.prepare(
      "SELECT COUNT(*) AS count FROM cognitive_decisions WHERE retrieved_ids_json != '[]'"
    ).get().count;
  }

  get feedbackSummary() {
    const rows = this.store.db.prepare(`
      SELECT prediction_source AS source, COUNT(*) AS predictions,
        SUM(CASE WHEN matched = 1 THEN 1 ELSE 0 END) AS matches,
        SUM(CASE WHEN matched = 0 THEN 1 ELSE 0 END) AS mismatches,
        AVG(prediction_error) AS meanError,
        SUM(CASE WHEN matched IS NOT NULL THEN 1 ELSE 0 END) AS evaluated
      FROM prediction_feedback GROUP BY prediction_source ORDER BY prediction_source
    `).all();
    return {
      total: rows.reduce((sum, row) => sum + row.predictions, 0),
      evaluated: rows.reduce((sum, row) => sum + row.evaluated, 0),
      sources: rows
    };
  }

  close() { this.agent.close(); }
}
