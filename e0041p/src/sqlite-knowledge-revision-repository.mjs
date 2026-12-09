import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const EVENT_TYPES = new Set(["bootstrap", "revise", "challenge", "reaffirm", "refute", "supersede", "context_split"]);
const CONFIDENCE = value => value == null ? null : (
  Number.isFinite(value) && value >= 0 && value <= 1 ? value : (() => { throw new Error("confidence must be in [0, 1]"); })()
);
const required = (value, label) => {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " must be a non-empty string");
  return value.trim();
};
const stringArray = (value, label) => {
  if (!Array.isArray(value)) throw new Error(label + " must be an array");
  const result = value.map(item => required(item, label));
  if (new Set(result).size !== result.length) throw new Error(label + " must not contain duplicates");
  return result;
};
const jsonObject = (value, label) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(label + " must be an object");
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error(label + " must be JSON serializable");
  return json;
};
const decodeRecord = row => row ? ({
  id: row.id, content: row.content, createdAt: row.created_at, metadata: JSON.parse(row.metadata_json)
}) : null;
const decodeEvent = row => row ? ({
  eventId: row.event_id, beliefKey: row.belief_key, eventType: row.event_type,
  priorRecordId: row.prior_record_id, newRecordId: row.new_record_id,
  reason: row.reason, observationRefs: JSON.parse(row.observation_refs_json),
  evidenceRefs: JSON.parse(row.evidence_refs_json),
  evaluatorDecision: JSON.parse(row.evaluator_decision_json),
  confidenceBefore: row.confidence_before, confidenceAfter: row.confidence_after,
  occurredAt: row.occurred_at
}) : null;

/**
 * E005 append-only revision lifecycle backed by the existing E004.1P SQLite file.
 * It deliberately does not own a second knowledge table: versions remain ordinary
 * immutable rows in knowledge_records and this repository only manages lineage.
 */
export class SqliteKnowledgeRevisionRepository {
  #filePath;
  #db = null;

  constructor({ filePath, busyTimeoutMs = 10000 } = {}) {
    if (typeof filePath !== "string" || !filePath.trim()) throw new Error("filePath is required");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0) throw new Error("invalid busyTimeoutMs");
    this.#filePath = filePath;
    this.busyTimeoutMs = busyTimeoutMs;
  }

  async open() {
    if (this.#db) return this;
    await mkdir(dirname(this.#filePath), { recursive: true });
    const db = new Database(this.#filePath);
    try {
      db.pragma("busy_timeout = " + this.busyTimeoutMs);
      db.pragma("journal_mode = WAL");
      db.pragma("synchronous = FULL");
      db.pragma("foreign_keys = ON");
      db.exec(`
        CREATE TABLE IF NOT EXISTS store_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS knowledge_records(
          sequence INTEGER PRIMARY KEY AUTOINCREMENT,
          id TEXT NOT NULL UNIQUE,
          content TEXT NOT NULL,
          created_at TEXT NOT NULL,
          metadata_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS knowledge_learning_journal(
          sequence INTEGER PRIMARY KEY AUTOINCREMENT,
          event_id TEXT NOT NULL UNIQUE,
          event_type TEXT NOT NULL CHECK(event_type IN ('prediction','observation','verification-selection','hypothesis-comparison','verification-execution','drift-detector')),
          belief_key TEXT NOT NULL,
          prediction_id TEXT,
          payload_json TEXT NOT NULL,
          occurred_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS knowledge_learning_journal_belief
          ON knowledge_learning_journal(belief_key, sequence);
        CREATE UNIQUE INDEX IF NOT EXISTS knowledge_learning_journal_prediction
          ON knowledge_learning_journal(prediction_id, event_type)
          WHERE prediction_id IS NOT NULL AND event_type IN ('prediction','observation');
        CREATE TRIGGER IF NOT EXISTS knowledge_learning_journal_no_update
          BEFORE UPDATE ON knowledge_learning_journal BEGIN
            SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
          END;
        CREATE TRIGGER IF NOT EXISTS knowledge_learning_journal_no_delete
          BEFORE DELETE ON knowledge_learning_journal BEGIN
            SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
          END;
        CREATE TABLE IF NOT EXISTS knowledge_revision_heads(
          belief_key TEXT PRIMARY KEY,
          current_record_id TEXT NOT NULL,
          version INTEGER NOT NULL CHECK(version >= 1),
          head_status TEXT NOT NULL DEFAULT 'active' CHECK(head_status IN ('active','challenged','refuted')),
          updated_at TEXT NOT NULL,
          FOREIGN KEY(current_record_id) REFERENCES knowledge_records(id) ON DELETE RESTRICT
        );
        CREATE TABLE IF NOT EXISTS knowledge_revision_events(
          event_id TEXT PRIMARY KEY,
          belief_key TEXT NOT NULL,
          event_type TEXT NOT NULL CHECK(event_type IN ('bootstrap','revise','challenge','reaffirm','refute','supersede','context_split')),
          prior_record_id TEXT,
          new_record_id TEXT,
          reason TEXT NOT NULL,
          observation_refs_json TEXT NOT NULL,
          evidence_refs_json TEXT NOT NULL,
          evaluator_decision_json TEXT NOT NULL,
          confidence_before REAL,
          confidence_after REAL,
          occurred_at TEXT NOT NULL,
          FOREIGN KEY(prior_record_id) REFERENCES knowledge_records(id) ON DELETE RESTRICT,
          FOREIGN KEY(new_record_id) REFERENCES knowledge_records(id) ON DELETE RESTRICT
        );
        CREATE INDEX IF NOT EXISTS knowledge_revision_events_belief
          ON knowledge_revision_events(belief_key, occurred_at, event_id);
        CREATE TRIGGER IF NOT EXISTS knowledge_revision_events_no_update
          BEFORE UPDATE ON knowledge_revision_events BEGIN
            SELECT RAISE(ABORT, 'knowledge revision events are append-only');
          END;
        CREATE TRIGGER IF NOT EXISTS knowledge_revision_events_no_delete
          BEFORE DELETE ON knowledge_revision_events BEGIN
            SELECT RAISE(ABORT, 'knowledge revision events are append-only');
          END;
        INSERT OR IGNORE INTO store_meta(key,value) VALUES('revision','0');
        INSERT OR IGNORE INTO store_meta(key,value) VALUES('e005_revision_schema_version','2');
        UPDATE store_meta SET value='4' WHERE key='e005_revision_schema_version';
      `);
      // Upgrade existing E005.3 databases without discarding journal history.
      const journalSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='knowledge_learning_journal'").get()?.sql ?? "";
      if (!journalSql.includes("verification-execution")) {
        const migrateJournal = db.transaction(() => {
          db.exec(`
            DROP TRIGGER IF EXISTS knowledge_learning_journal_no_update;
            DROP TRIGGER IF EXISTS knowledge_learning_journal_no_delete;
            DROP INDEX IF EXISTS knowledge_learning_journal_belief;
            DROP INDEX IF EXISTS knowledge_learning_journal_prediction;
            ALTER TABLE knowledge_learning_journal RENAME TO knowledge_learning_journal_legacy;
            CREATE TABLE knowledge_learning_journal(
              sequence INTEGER PRIMARY KEY AUTOINCREMENT,
              event_id TEXT NOT NULL UNIQUE,
              event_type TEXT NOT NULL CHECK(event_type IN ('prediction','observation','verification-selection','hypothesis-comparison','verification-execution','drift-detector')),
              belief_key TEXT NOT NULL,
              prediction_id TEXT,
              payload_json TEXT NOT NULL,
              occurred_at TEXT NOT NULL
            );
            INSERT INTO knowledge_learning_journal(sequence,event_id,event_type,belief_key,prediction_id,payload_json,occurred_at)
              SELECT sequence,event_id,event_type,belief_key,prediction_id,payload_json,occurred_at
              FROM knowledge_learning_journal_legacy ORDER BY sequence;
            DROP TABLE knowledge_learning_journal_legacy;
            CREATE INDEX knowledge_learning_journal_belief ON knowledge_learning_journal(belief_key, sequence);
            CREATE UNIQUE INDEX knowledge_learning_journal_prediction
              ON knowledge_learning_journal(prediction_id, event_type)
              WHERE prediction_id IS NOT NULL AND event_type IN ('prediction','observation');
            CREATE TRIGGER knowledge_learning_journal_no_update
              BEFORE UPDATE ON knowledge_learning_journal BEGIN
                SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
              END;
            CREATE TRIGGER knowledge_learning_journal_no_delete
              BEFORE DELETE ON knowledge_learning_journal BEGIN
                SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
              END;
          `);
        });
        migrateJournal();
      }
      // Upgrade the append-only learning journal to include detector telemetry.
      // Rebuild transactionally so every historical event, sequence and trigger survives.
      const currentJournalSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='knowledge_learning_journal'").get()?.sql ?? "";
      if (!currentJournalSql.includes("drift-detector")) {
        const migrateDriftJournal = db.transaction(() => {
          db.exec(`
            DROP TRIGGER IF EXISTS knowledge_learning_journal_no_update;
            DROP TRIGGER IF EXISTS knowledge_learning_journal_no_delete;
            DROP INDEX IF EXISTS knowledge_learning_journal_belief;
            DROP INDEX IF EXISTS knowledge_learning_journal_prediction;
            ALTER TABLE knowledge_learning_journal RENAME TO knowledge_learning_journal_pre_drift;
            CREATE TABLE knowledge_learning_journal(
              sequence INTEGER PRIMARY KEY AUTOINCREMENT,
              event_id TEXT NOT NULL UNIQUE,
              event_type TEXT NOT NULL CHECK(event_type IN ('prediction','observation','verification-selection','hypothesis-comparison','verification-execution','drift-detector')),
              belief_key TEXT NOT NULL,
              prediction_id TEXT,
              payload_json TEXT NOT NULL,
              occurred_at TEXT NOT NULL
            );
            INSERT INTO knowledge_learning_journal(sequence,event_id,event_type,belief_key,prediction_id,payload_json,occurred_at)
              SELECT sequence,event_id,event_type,belief_key,prediction_id,payload_json,occurred_at
              FROM knowledge_learning_journal_pre_drift ORDER BY sequence;
            DROP TABLE knowledge_learning_journal_pre_drift;
            CREATE INDEX knowledge_learning_journal_belief ON knowledge_learning_journal(belief_key, sequence);
            CREATE UNIQUE INDEX knowledge_learning_journal_prediction
              ON knowledge_learning_journal(prediction_id, event_type)
              WHERE prediction_id IS NOT NULL AND event_type IN ('prediction','observation');
            CREATE TRIGGER knowledge_learning_journal_no_update
              BEFORE UPDATE ON knowledge_learning_journal BEGIN
                SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
              END;
            CREATE TRIGGER knowledge_learning_journal_no_delete
              BEFORE DELETE ON knowledge_learning_journal BEGIN
                SELECT RAISE(ABORT, 'knowledge learning journal is append-only');
              END;
            UPDATE store_meta SET value='4' WHERE key='e005_revision_schema_version';
          `);
        });
        migrateDriftJournal();
      }

      const headColumns = db.pragma("table_info(knowledge_revision_heads)");
      if (!headColumns.some(column => column.name === "head_status")) {
        db.exec("ALTER TABLE knowledge_revision_heads ADD COLUMN head_status TEXT NOT NULL DEFAULT 'active'");
      }
      this.#db = db;
      this.#insertEvent = db.prepare(`
        INSERT INTO knowledge_revision_events(
          event_id,belief_key,event_type,prior_record_id,new_record_id,reason,
          observation_refs_json,evidence_refs_json,evaluator_decision_json,
          confidence_before,confidence_after,occurred_at
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
      `);
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  bootstrapBelief({ beliefKey, recordId, reason, evidenceRefs = [], evaluatorDecision = {}, confidence = null, occurredAt = new Date().toISOString() } = {}) {
    this.#assertOpen();
    beliefKey = required(beliefKey, "beliefKey");
    recordId = required(recordId, "recordId");
    reason = required(reason, "reason");
    evidenceRefs = stringArray(evidenceRefs, "evidenceRefs");
    confidence = CONFIDENCE(confidence);
    if (!Number.isFinite(Date.parse(occurredAt))) throw new Error("occurredAt must be a valid timestamp");
    const decisionJson = jsonObject(evaluatorDecision, "evaluatorDecision");
    const eventId = randomUUID();
    const tx = this.#db.transaction(() => {
      if (!this.#db.prepare("SELECT 1 FROM knowledge_records WHERE id=?").get(recordId)) {
        throw new Error("bootstrap record does not exist in shared knowledge_records");
      }
      if (this.#db.prepare("SELECT 1 FROM knowledge_revision_heads WHERE belief_key=?").get(beliefKey)) {
        throw new Error("beliefKey is already registered");
      }
      this.#db.prepare("INSERT INTO knowledge_revision_heads(belief_key,current_record_id,version,updated_at) VALUES(?,?,1,?)")
        .run(beliefKey, recordId, new Date(occurredAt).toISOString());
      this.#insertEvent.run(eventId, beliefKey, "bootstrap", null, recordId, reason,
        JSON.stringify([]), JSON.stringify(evidenceRefs), decisionJson, null, confidence, new Date(occurredAt).toISOString());
      this.#bumpRevision();
    });
    tx();
    return this.getCurrent(beliefKey);
  }

  reviseBelief({ beliefKey, expectedCurrentRecordId, newRecord, reason, observationRefs = [], evidenceRefs = [], evaluatorDecision = {}, confidenceBefore = null, confidenceAfter = null, eventType = "revise", occurredAt = new Date().toISOString() } = {}) {
    this.#assertOpen();
    beliefKey = required(beliefKey, "beliefKey");
    expectedCurrentRecordId = required(expectedCurrentRecordId, "expectedCurrentRecordId");
    reason = required(reason, "reason");
    if (!["revise", "supersede", "context_split"].includes(eventType)) throw new Error("eventType must be revise, supersede or context_split");
    if (!newRecord || typeof newRecord !== "object") throw new Error("newRecord is required");
    const id = required(newRecord.id, "newRecord.id");
    const content = required(newRecord.content, "newRecord.content");
    const createdAt = newRecord.createdAt ?? occurredAt;
    if (!Number.isFinite(Date.parse(createdAt)) || !Number.isFinite(Date.parse(occurredAt))) throw new Error("record and event timestamps must be valid");
    const metadataJson = jsonObject(newRecord.metadata ?? {}, "newRecord.metadata");
    observationRefs = stringArray(observationRefs, "observationRefs");
    evidenceRefs = stringArray(evidenceRefs, "evidenceRefs");
    confidenceBefore = CONFIDENCE(confidenceBefore);
    confidenceAfter = CONFIDENCE(confidenceAfter);
    const decisionJson = jsonObject(evaluatorDecision, "evaluatorDecision");
    const eventId = randomUUID();
    const tx = this.#db.transaction(() => {
      const head = this.#db.prepare("SELECT current_record_id,version FROM knowledge_revision_heads WHERE belief_key=?").get(beliefKey);
      if (!head) throw new Error("beliefKey is not registered");
      if (head.current_record_id !== expectedCurrentRecordId) throw new Error("stale revision: current belief head has changed");
      this.#db.prepare("INSERT INTO knowledge_records(id,content,created_at,metadata_json) VALUES(?,?,?,?)")
        .run(id, content, new Date(createdAt).toISOString(), metadataJson);
      this.#insertEvent.run(eventId, beliefKey, eventType, head.current_record_id, id, reason,
        JSON.stringify(observationRefs), JSON.stringify(evidenceRefs), decisionJson,
        confidenceBefore, confidenceAfter, new Date(occurredAt).toISOString());
      const changed = this.#db.prepare(`
        UPDATE knowledge_revision_heads
        SET current_record_id=?, version=version+1, head_status='active', updated_at=?
        WHERE belief_key=? AND current_record_id=?
      `).run(id, new Date(occurredAt).toISOString(), beliefKey, expectedCurrentRecordId);
      if (changed.changes !== 1) throw new Error("concurrent revision conflict");
      this.#bumpRevision();
    });
    tx();
    return this.getCurrent(beliefKey);
  }

  /**
   * Atomically commits a belief revision and the observation that caused it.
   * Either the immutable record, revision event, head update and journal event
   * all become durable, or none of them do.
   */
  reviseBeliefWithLearningEvent({
    beliefKey, expectedCurrentRecordId, newRecord, reason,
    observationRefs = [], evidenceRefs = [], evaluatorDecision = {},
    confidenceBefore = null, confidenceAfter = null, eventType = "revise",
    occurredAt = new Date().toISOString(), learningEvent
  } = {}) {
    this.#assertOpen();
    beliefKey = required(beliefKey, "beliefKey");
    expectedCurrentRecordId = required(expectedCurrentRecordId, "expectedCurrentRecordId");
    reason = required(reason, "reason");
    if (!["revise", "supersede", "context_split"].includes(eventType)) throw new Error("eventType must be revise, supersede or context_split");
    if (!newRecord || typeof newRecord !== "object") throw new Error("newRecord is required");
    const id = required(newRecord.id, "newRecord.id");
    const content = required(newRecord.content, "newRecord.content");
    const createdAt = newRecord.createdAt ?? occurredAt;
    if (!Number.isFinite(Date.parse(createdAt)) || !Number.isFinite(Date.parse(occurredAt))) throw new Error("record and event timestamps must be valid");
    const metadataJson = jsonObject(newRecord.metadata ?? {}, "newRecord.metadata");
    observationRefs = stringArray(observationRefs, "observationRefs");
    evidenceRefs = stringArray(evidenceRefs, "evidenceRefs");
    confidenceBefore = CONFIDENCE(confidenceBefore);
    confidenceAfter = CONFIDENCE(confidenceAfter);
    const decisionJson = jsonObject(evaluatorDecision, "evaluatorDecision");
    if (!learningEvent || typeof learningEvent !== "object") throw new Error("learningEvent is required");
    const journal = this.#normalizeLearningEvent(learningEvent);
    if (this.#hasMatchingLearningEvent(journal)) {
      const committedRevision = this.#db.prepare(`
        SELECT event_type,prior_record_id,new_record_id,reason,observation_refs_json,
          evidence_refs_json,evaluator_decision_json,confidence_before,confidence_after,occurred_at
        FROM knowledge_revision_events
        WHERE belief_key=? AND new_record_id=? AND event_type=?
      `).get(beliefKey, id, eventType);
      const head = this.getCurrent(beliefKey);
      const expectedOccurredAt = new Date(occurredAt).toISOString();
      const expectedCreatedAt = new Date(createdAt).toISOString();
      const exactRevisionMatch = committedRevision
        && committedRevision.prior_record_id === expectedCurrentRecordId
        && committedRevision.reason === reason
        && committedRevision.observation_refs_json === JSON.stringify(observationRefs)
        && committedRevision.evidence_refs_json === JSON.stringify(evidenceRefs)
        && committedRevision.evaluator_decision_json === decisionJson
        && committedRevision.confidence_before === confidenceBefore
        && committedRevision.confidence_after === confidenceAfter
        && committedRevision.occurred_at === expectedOccurredAt;
      if (!exactRevisionMatch || !head || head.record.id !== id) {
        throw new Error("learning event retry does not match the committed revision");
      }
      const storedRecord = this.getHistoricalRecord(id);
      if (!storedRecord || storedRecord.content !== content
          || storedRecord.createdAt !== expectedCreatedAt
          || JSON.stringify(storedRecord.metadata) !== metadataJson) {
        throw new Error("conflicting revision payload for learning eventId: " + journal.eventId);
      }
      return { head, learningEvent: journal };
    }
    const revisionEventId = randomUUID();
    const tx = this.#db.transaction(() => {
      const head = this.#db.prepare("SELECT current_record_id,version FROM knowledge_revision_heads WHERE belief_key=?").get(beliefKey);
      if (!head) throw new Error("beliefKey is not registered");
      if (head.current_record_id !== expectedCurrentRecordId) throw new Error("stale revision: current belief head has changed");
      if (journal.beliefKey !== beliefKey) throw new Error("learning event beliefKey must match revision beliefKey");
      this.#db.prepare("INSERT INTO knowledge_records(id,content,created_at,metadata_json) VALUES(?,?,?,?)")
        .run(id, content, new Date(createdAt).toISOString(), metadataJson);
      this.#insertEvent.run(revisionEventId, beliefKey, eventType, head.current_record_id, id, reason,
        JSON.stringify(observationRefs), JSON.stringify(evidenceRefs), decisionJson,
        confidenceBefore, confidenceAfter, new Date(occurredAt).toISOString());
      const changed = this.#db.prepare(`
        UPDATE knowledge_revision_heads
        SET current_record_id=?, version=version+1, head_status='active', updated_at=?
        WHERE belief_key=? AND current_record_id=?
      `).run(id, new Date(occurredAt).toISOString(), beliefKey, expectedCurrentRecordId);
      if (changed.changes !== 1) throw new Error("concurrent revision conflict");
      this.#insertLearningEvent(journal);
      this.#bumpRevision();
    });
    tx();
    return { head: this.getCurrent(beliefKey), learningEvent: journal };
  }

  #hasMatchingLearningEvent(event) {
    const existing = this.#db.prepare(`
      SELECT event_type,belief_key,prediction_id,payload_json,occurred_at
      FROM knowledge_learning_journal WHERE event_id=?
    `).get(event.eventId);
    if (!existing) return false;
    const matches = existing.event_type === event.eventType
      && existing.belief_key === event.beliefKey
      && existing.prediction_id === event.predictionId
      && existing.payload_json === event.payloadJson
      && existing.occurred_at === event.occurredAt;
    if (!matches) throw new Error("conflicting reuse of learning eventId: " + event.eventId);
    return true;
  }

  #normalizeLearningEvent({ eventId = randomUUID(), eventType, beliefKey, predictionId = null, payload, occurredAt = new Date().toISOString() } = {}) {
    eventId = required(eventId, "eventId");
    beliefKey = required(beliefKey, "beliefKey");
    if (!["prediction", "observation", "verification-selection", "hypothesis-comparison", "verification-execution", "drift-detector"].includes(eventType)) {
      throw new Error("eventType must be a supported learning journal event");
    }
    if (predictionId !== null) predictionId = required(predictionId, "predictionId");
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("payload must be an object");
    const payloadJson = jsonObject(payload, "payload");
    if (!Number.isFinite(Date.parse(occurredAt))) throw new Error("occurredAt must be a valid timestamp");
    return { eventId, eventType, beliefKey, predictionId, payload: JSON.parse(payloadJson), payloadJson, occurredAt: new Date(occurredAt).toISOString() };
  }

  #insertLearningEvent(event) {
    this.#db.prepare(`
      INSERT INTO knowledge_learning_journal(event_id,event_type,belief_key,prediction_id,payload_json,occurred_at)
      VALUES(?,?,?,?,?,?)
    `).run(event.eventId, event.eventType, event.beliefKey, event.predictionId, event.payloadJson, event.occurredAt);
  }

  recordDecision({ beliefKey, expectedCurrentRecordId, eventType, reason, observationRefs = [], evidenceRefs = [], evaluatorDecision = {}, confidenceBefore = null, confidenceAfter = null, occurredAt = new Date().toISOString() } = {}) {
    this.#assertOpen();
    beliefKey = required(beliefKey, "beliefKey");
    expectedCurrentRecordId = required(expectedCurrentRecordId, "expectedCurrentRecordId");
    if (!["challenge", "reaffirm", "refute"].includes(eventType)) throw new Error("eventType must be challenge, reaffirm or refute");
    reason = required(reason, "reason");
    observationRefs = stringArray(observationRefs, "observationRefs");
    evidenceRefs = stringArray(evidenceRefs, "evidenceRefs");
    confidenceBefore = CONFIDENCE(confidenceBefore);
    confidenceAfter = CONFIDENCE(confidenceAfter);
    const decisionJson = jsonObject(evaluatorDecision, "evaluatorDecision");
    if (!Number.isFinite(Date.parse(occurredAt))) throw new Error("occurredAt must be a valid timestamp");
    const eventId = randomUUID();
    const tx = this.#db.transaction(() => {
      const head = this.#db.prepare("SELECT current_record_id FROM knowledge_revision_heads WHERE belief_key=?").get(beliefKey);
      if (!head) throw new Error("beliefKey is not registered");
      if (head.current_record_id !== expectedCurrentRecordId) throw new Error("stale decision: current belief head has changed");
      this.#insertEvent.run(eventId, beliefKey, eventType, head.current_record_id, null, reason,
        JSON.stringify(observationRefs), JSON.stringify(evidenceRefs), decisionJson,
        confidenceBefore, confidenceAfter, new Date(occurredAt).toISOString());
      const headStatus = eventType === "refute" ? "refuted" : eventType === "challenge" ? "challenged" : "active";
      this.#db.prepare("UPDATE knowledge_revision_heads SET head_status=?,updated_at=? WHERE belief_key=?")
        .run(headStatus, new Date(occurredAt).toISOString(), beliefKey);
      this.#bumpRevision();
    });
    tx();
    return this.listEvents(beliefKey).at(-1);
  }

  /** Atomically append a challenge/reaffirm/refute decision and its causative learning event. */
  recordDecisionWithLearningEvent({
    beliefKey, expectedCurrentRecordId, eventType, reason, observationRefs = [],
    evidenceRefs = [], evaluatorDecision = {}, confidenceBefore = null,
    confidenceAfter = null, occurredAt = new Date().toISOString(), learningEvent
  } = {}) {
    this.#assertOpen();
    beliefKey = required(beliefKey, "beliefKey");
    expectedCurrentRecordId = required(expectedCurrentRecordId, "expectedCurrentRecordId");
    if (!["challenge", "reaffirm", "refute"].includes(eventType)) throw new Error("eventType must be challenge, reaffirm or refute");
    reason = required(reason, "reason");
    observationRefs = stringArray(observationRefs, "observationRefs");
    evidenceRefs = stringArray(evidenceRefs, "evidenceRefs");
    confidenceBefore = CONFIDENCE(confidenceBefore);
    confidenceAfter = CONFIDENCE(confidenceAfter);
    const decisionJson = jsonObject(evaluatorDecision, "evaluatorDecision");
    if (!Number.isFinite(Date.parse(occurredAt))) throw new Error("occurredAt must be a valid timestamp");
    if (!learningEvent || typeof learningEvent !== "object") throw new Error("learningEvent is required");
    const journal = this.#normalizeLearningEvent(learningEvent);
    if (journal.eventType !== "observation" || journal.beliefKey !== beliefKey) {
      throw new Error("decision learningEvent must be an observation for the same beliefKey");
    }
    if (this.#hasMatchingLearningEvent(journal)) {
      const committedDecision = this.#db.prepare(`
        SELECT event_id,belief_key,event_type,prior_record_id,new_record_id,reason,
          observation_refs_json,evidence_refs_json,evaluator_decision_json,
          confidence_before,confidence_after,occurred_at
        FROM knowledge_revision_events
        WHERE belief_key=? AND event_type=? AND new_record_id IS NULL
          AND prior_record_id=? AND reason=? AND observation_refs_json=?
          AND evidence_refs_json=? AND evaluator_decision_json=?
          AND confidence_before IS ? AND confidence_after IS ? AND occurred_at=?
        ORDER BY rowid DESC LIMIT 1
      `).get(
        beliefKey, eventType, expectedCurrentRecordId, reason,
        JSON.stringify(observationRefs), JSON.stringify(evidenceRefs), decisionJson,
        confidenceBefore, confidenceAfter, new Date(occurredAt).toISOString()
      );
      const head = this.getCurrent(beliefKey);
      const expectedStatus = eventType === "challenge" ? "challenged" : eventType === "refute" ? "refuted" : "active";
      if (!committedDecision || !head || head.record.id !== expectedCurrentRecordId || head.status !== expectedStatus) {
        throw new Error("learning event retry does not match the committed decision");
      }
      return { decision: decodeEvent(committedDecision), learningEvent: journal };
    }
    const eventId = randomUUID();
    const tx = this.#db.transaction(() => {
      const head = this.#db.prepare("SELECT current_record_id,head_status FROM knowledge_revision_heads WHERE belief_key=?").get(beliefKey);
      if (!head) throw new Error("beliefKey is not registered");
      if (head.current_record_id !== expectedCurrentRecordId) throw new Error("stale decision: current belief head has changed");
      if (eventType === "challenge" && head.head_status !== "active") {
        throw new Error("stale challenge: belief is no longer active");
      }
      if (eventType === "reaffirm" && head.head_status !== "challenged") {
        throw new Error("stale reaffirmation: belief is no longer challenged");
      }
      if (eventType === "refute" && head.head_status === "refuted") {
        throw new Error("stale refutation: belief is already refuted");
      }
      this.#insertEvent.run(eventId, beliefKey, eventType, head.current_record_id, null, reason,
        JSON.stringify(observationRefs), JSON.stringify(evidenceRefs), decisionJson,
        confidenceBefore, confidenceAfter, new Date(occurredAt).toISOString());
      const headStatus = eventType === "refute" ? "refuted" : eventType === "challenge" ? "challenged" : "active";
      this.#db.prepare("UPDATE knowledge_revision_heads SET head_status=?,updated_at=? WHERE belief_key=?")
        .run(headStatus, new Date(occurredAt).toISOString(), beliefKey);
      this.#insertLearningEvent(journal);
      this.#bumpRevision();
    });
    tx();
    return { decision: this.listEvents(beliefKey).at(-1), learningEvent: journal };
  }

  /** Append an immutable prediction/observation/verification trace to the shared SQLite file. */
  appendLearningEvent({ eventId = randomUUID(), eventType, beliefKey, predictionId = null, payload, occurredAt = new Date().toISOString() } = {}) {
    this.#assertOpen();
    const event = this.#normalizeLearningEvent({ eventId, eventType, beliefKey, predictionId, payload, occurredAt });
    if (this.#hasMatchingLearningEvent(event)) {
      return { eventId: event.eventId, eventType: event.eventType, beliefKey: event.beliefKey, predictionId: event.predictionId, payload: event.payload, occurredAt: event.occurredAt };
    }
    this.#insertLearningEvent(event);
    this.#bumpRevision();
    return { eventId: event.eventId, eventType: event.eventType, beliefKey: event.beliefKey, predictionId: event.predictionId, payload: event.payload, occurredAt: event.occurredAt };
  }

  listLearningJournal({ beliefKey = null, beliefKeyPrefix = null, eventType = null, limit = 10000, afterSequence = 0 } = {}) {
    this.#assertOpen();
    if (beliefKey !== null) beliefKey = required(beliefKey, "beliefKey");
    if (beliefKeyPrefix !== null) beliefKeyPrefix = required(beliefKeyPrefix, "beliefKeyPrefix");
    if (beliefKey !== null && beliefKeyPrefix !== null) throw new Error("specify beliefKey or beliefKeyPrefix, not both");
    if (eventType !== null && !["prediction", "observation", "verification-selection", "hypothesis-comparison", "verification-execution", "drift-detector"].includes(eventType)) {
      throw new Error("invalid learning journal eventType");
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100000) throw new Error("limit must be an integer from 1 to 100000");
    if (!Number.isSafeInteger(afterSequence) || afterSequence < 0) throw new Error("afterSequence must be a non-negative safe integer");
    const clauses = ["sequence > ?"], values = [afterSequence];
    if (beliefKey !== null) { clauses.push("belief_key=?"); values.push(beliefKey); }
    if (beliefKeyPrefix !== null) { clauses.push("substr(belief_key,1,?)=?"); values.push(beliefKeyPrefix.length, beliefKeyPrefix); }
    if (eventType !== null) { clauses.push("event_type=?"); values.push(eventType); }
    values.push(limit);
    const where = " WHERE " + clauses.join(" AND ");
    return this.#db.prepare("SELECT sequence,event_id,event_type,belief_key,prediction_id,payload_json,occurred_at FROM knowledge_learning_journal" + where + " ORDER BY sequence LIMIT ?")
      .all(...values).map(row => ({
        sequence: row.sequence, eventId: row.event_id, type: row.event_type, beliefKey: row.belief_key,
        predictionId: row.prediction_id, payload: JSON.parse(row.payload_json), occurredAt: row.occurred_at
      }));
  }

  getCurrent(beliefKey) {
    this.#assertOpen();
    const row = this.#db.prepare(`
      SELECT h.belief_key,h.current_record_id,h.version,h.head_status,h.updated_at,
             k.id,k.content,k.created_at,k.metadata_json
      FROM knowledge_revision_heads h
      JOIN knowledge_records k ON k.id=h.current_record_id
      WHERE h.belief_key=?
    `).get(required(beliefKey, "beliefKey"));
    return row ? {
      beliefKey: row.belief_key, version: row.version, status: row.head_status, updatedAt: row.updated_at,
      record: decodeRecord(row)
    } : null;
  }

  getHistoricalRecord(recordId) {
    this.#assertOpen();
    return decodeRecord(this.#db.prepare("SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE id=?")
      .get(required(recordId, "recordId")));
  }

  listEvents(beliefKey) {
    this.#assertOpen();
    return this.#db.prepare("SELECT * FROM knowledge_revision_events WHERE belief_key=? ORDER BY rowid")
      .all(required(beliefKey, "beliefKey")).map(decodeEvent);
  }

  listHeads() {
    this.#assertOpen();
    return this.#db.prepare("SELECT belief_key,current_record_id,version,head_status,updated_at FROM knowledge_revision_heads ORDER BY belief_key")
      .all().map(row => ({ beliefKey: row.belief_key, currentRecordId: row.current_record_id, version: row.version, status: row.head_status, updatedAt: row.updated_at }));
  }

  #insertEvent = null;

  #bumpRevision() {
    this.#db.prepare("UPDATE store_meta SET value=CAST(value AS INTEGER)+1 WHERE key='revision'").run();
  }

  #assertOpen() {
    if (!this.#db) throw new Error("revision repository is not open");
  }

  async close() {
    this.#assertOpen();
    this.#db.close();
    this.#db = null;
  }
}
