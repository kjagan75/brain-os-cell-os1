import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const VERSION = 2;
const RELATION_TYPES = new Set([
  "supports", "contradicts", "derived_from", "part_of", "instance_of",
  "causes", "precedes", "associated_with", "requires", "achieves", "translates_to"
]);
const RELATION_STATUSES = new Set(["proposed", "validated", "rejected"]);
const SOURCE_TYPES = new Set([
  "direct_observation", "user_input", "experiment", "external_reference",
  "system_inference", "imported_knowledge"
]);

// Concurrent processes may both attempt to switch a newly-created database to
// WAL mode. SQLite can return SQLITE_BUSY immediately for this PRAGMA even
// when busy_timeout is configured, so retry this one-time initialisation step
// within the caller's configured lock budget.
async function enableWalWithRetry(db, busyTimeoutMs) {
  const deadline = Date.now() + busyTimeoutMs;
  let delayMs = 10;
  while (true) {
    try {
      await enableWalWithRetry(db, this.#busyTimeoutMs);
      return;
    } catch (error) {
      const isLockContention = error?.code === "SQLITE_BUSY" || error?.code === "SQLITE_LOCKED";
      if (!isLockContention || Date.now() >= deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, delayMs));
      delayMs = Math.min(delayMs * 2, 100);
    }
  }
}

function normalise({ id = randomUUID(), content, metadata = {}, createdAt = new Date().toISOString() } = {}) {
  if (typeof id !== "string" || !id.trim()) throw new Error("id must be a non-empty string");
  if (typeof content !== "string" || !content.trim()) throw new Error("content must be a non-empty string");
  if (typeof createdAt !== "string" || !createdAt.trim()) throw new Error("createdAt must be a non-empty string");
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("metadata must be a plain JSON object");
  const prototype = Object.getPrototypeOf(metadata);
  if (prototype !== Object.prototype && prototype !== null) throw new Error("metadata must be a plain JSON object");
  let metadataJson;
  try { metadataJson = JSON.stringify(metadata); } catch { throw new Error("metadata must be JSON serializable"); }
  if (metadataJson === undefined) throw new Error("metadata must be JSON serializable");
  return { id, content, createdAt, metadataJson };
}

function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " must be a non-empty string");
  return value.trim();
}

function normaliseRelation(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("knowledge relation is required");
  const id = nonEmpty(input.id, "relation id");
  const from = nonEmpty(input.from, "relation from");
  const to = nonEmpty(input.to, "relation to");
  if (from === to) throw new Error("self-relations are not allowed");
  if (!RELATION_TYPES.has(input.type)) throw new Error("unsupported knowledge relation type");
  if (!RELATION_STATUSES.has(input.status)) throw new Error("unsupported knowledge relation status");
  if (typeof input.confidence !== "number" || !Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1) {
    throw new Error("relation confidence must be a finite number in [0, 1]");
  }
  const provenance = input.provenance;
  if (!provenance || typeof provenance !== "object" || Array.isArray(provenance) || !SOURCE_TYPES.has(provenance.sourceType)) {
    throw new Error("unsupported relation provenance");
  }
  const sourceRef = nonEmpty(provenance.sourceRef, "provenance sourceRef");
  const recordedAt = nonEmpty(provenance.recordedAt, "provenance recordedAt");
  if (!Number.isFinite(Date.parse(recordedAt)) || !/^\d{4}-\d{2}-\d{2}T/.test(recordedAt)) {
    throw new Error("provenance recordedAt must be an ISO-8601 timestamp");
  }
  if (!Array.isArray(input.evidenceRefs)) throw new Error("evidenceRefs must be an array");
  const evidenceRefs = input.evidenceRefs.map(value => nonEmpty(value, "evidenceRefs"));
  if (new Set(evidenceRefs).size !== evidenceRefs.length) throw new Error("evidenceRefs must not contain duplicates");
  evidenceRefs.sort((a, b) => a.localeCompare(b));
  if (input.status === "validated" && evidenceRefs.length === 0) {
    throw new Error("validated relation requires at least one evidence reference");
  }
  return {
    id, from, to, type: input.type, status: input.status, confidence: input.confidence,
    provenance: { sourceType: provenance.sourceType, sourceRef, recordedAt: new Date(recordedAt).toISOString() },
    evidenceRefs
  };
}

async function enableWalMode(db, { attempts = 8, initialDelayMs = 10 } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      db.pragma("journal_mode = WAL");
      return;
    } catch (error) {
      if (error.code !== "SQLITE_BUSY" || attempt >= attempts) throw error;
      await new Promise(resolve => setTimeout(resolve, initialDelayMs * (2 ** attempt)));
    }
  }
}

function decode(row) {
  return row ? {
    id: row.id,
    content: row.content,
    createdAt: row.created_at,
    metadata: JSON.parse(row.metadata_json)
  } : null;
}

function decodeRelation(row) {
  return row ? {
    id: row.relation_id,
    from: row.from_id,
    to: row.to_id,
    type: row.relation_type,
    status: row.status,
    confidence: row.confidence,
    provenance: JSON.parse(row.provenance_json),
    evidenceRefs: JSON.parse(row.evidence_refs_json)
  } : null;
}

export class SqliteKnowledgeStore {
  #filePath;
  #busyTimeoutMs;
  #db = null;
  #closed = true;
  #writeQueue = Promise.resolve();

  constructor({ filePath, busyTimeoutMs = 5000 } = {}) {
    if (typeof filePath !== "string" || !filePath.trim()) throw new Error("filePath is required");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0) throw new Error("invalid busyTimeoutMs");
    this.#filePath = filePath;
    this.#busyTimeoutMs = busyTimeoutMs;
  }

  get revision() {
    this.#assertOpen();
    return Number(this.#db.prepare("SELECT value FROM store_meta WHERE key='revision'").pluck().get());
  }

  get count() {
    this.#assertOpen();
    return Number(this.#db.prepare("SELECT COUNT(*) FROM knowledge_records").pluck().get());
  }

  async open() {
    if (!this.#closed && this.#db) return this;
    await mkdir(dirname(this.#filePath), { recursive: true });
    const db = new Database(this.#filePath);
    try {
      db.pragma("busy_timeout = " + this.#busyTimeoutMs);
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
      `);
      db.transaction(() => {
        db.prepare("INSERT OR IGNORE INTO store_meta(key,value) VALUES('schema_version','1')").run();
        db.prepare("INSERT OR IGNORE INTO store_meta(key,value) VALUES('revision','0')").run();
      })();
      const version = Number(db.prepare("SELECT value FROM store_meta WHERE key='schema_version'").pluck().get());
      if (version > VERSION || version < 1) throw new Error("unsupported SQLite knowledge store schema version");
      if (version < 2) {
        db.transaction(() => {
          db.exec(`
            CREATE TABLE IF NOT EXISTS knowledge_relations(
              relation_id TEXT PRIMARY KEY,
              from_id TEXT NOT NULL,
              to_id TEXT NOT NULL,
              relation_type TEXT NOT NULL,
              status TEXT NOT NULL,
              confidence REAL NOT NULL,
              provenance_json TEXT NOT NULL,
              evidence_refs_json TEXT NOT NULL,
              FOREIGN KEY(from_id) REFERENCES knowledge_records(id) ON DELETE CASCADE,
              FOREIGN KEY(to_id) REFERENCES knowledge_records(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS knowledge_relations_from ON knowledge_relations(from_id);
            CREATE INDEX IF NOT EXISTS knowledge_relations_to ON knowledge_relations(to_id);
          `);
          db.prepare("UPDATE store_meta SET value='2' WHERE key='schema_version'").run();
        })();
      } else {
        db.exec(`
          CREATE TABLE IF NOT EXISTS knowledge_relations(
            relation_id TEXT PRIMARY KEY,
            from_id TEXT NOT NULL,
            to_id TEXT NOT NULL,
            relation_type TEXT NOT NULL,
            status TEXT NOT NULL,
            confidence REAL NOT NULL,
            provenance_json TEXT NOT NULL,
            evidence_refs_json TEXT NOT NULL,
            FOREIGN KEY(from_id) REFERENCES knowledge_records(id) ON DELETE CASCADE,
            FOREIGN KEY(to_id) REFERENCES knowledge_records(id) ON DELETE CASCADE
          );
          CREATE INDEX IF NOT EXISTS knowledge_relations_from ON knowledge_relations(from_id);
          CREATE INDEX IF NOT EXISTS knowledge_relations_to ON knowledge_relations(to_id);
        `);
      }
      const check = db.pragma("quick_check");
      if (check[0]?.quick_check !== "ok") throw new Error("SQLite knowledge store integrity check failed");
      this.#db = db;
      this.#closed = false;
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  add(options = {}) {
    return this.addMany([options]).then(rows => rows[0]);
  }

  addMany(optionsList = []) {
    const operation = this.#writeQueue.then(() => this.#addMany(optionsList));
    this.#writeQueue = operation.catch(() => {});
    return operation;
  }

  async #addMany(optionsList) {
    this.#assertOpen();
    if (!Array.isArray(optionsList) || !optionsList.length) throw new Error("addMany requires at least one record");
    const records = optionsList.map(normalise);
    const ids = new Set();
    for (const record of records) {
      if (ids.has(record.id)) throw new Error("duplicate knowledge record id in batch");
      ids.add(record.id);
    }
    const insert = this.#db.prepare("INSERT INTO knowledge_records(id,content,created_at,metadata_json) VALUES(?,?,?,?)");
    const transaction = this.#db.transaction(() => {
      for (const record of records) insert.run(record.id, record.content, record.createdAt, record.metadataJson);
      this.#db.prepare("UPDATE store_meta SET value=CAST(value AS INTEGER)+? WHERE key='revision'").run(records.length);
    });
    transaction();
    return records.map(record => ({
      id: record.id, content: record.content, createdAt: record.createdAt,
      metadata: JSON.parse(record.metadataJson)
    }));
  }

  addRelation(input) {
    const operation = this.#writeQueue.then(() => this.#addRelation(input));
    this.#writeQueue = operation.catch(() => {});
    return operation;
  }

  async #addRelation(input) {
    this.#assertOpen();
    const relation = normaliseRelation(input);
    const insert = this.#db.prepare(`
      INSERT INTO knowledge_relations(
        relation_id,from_id,to_id,relation_type,status,confidence,provenance_json,evidence_refs_json
      ) VALUES(?,?,?,?,?,?,?,?)
    `);
    const transaction = this.#db.transaction(() => {
      const endpoints = this.#db.prepare("SELECT COUNT(*) AS count FROM knowledge_records WHERE id IN (?,?)").get(relation.from, relation.to);
      if (endpoints.count !== 2) throw new Error("knowledge relation endpoint not found");
      insert.run(
        relation.id, relation.from, relation.to, relation.type, relation.status, relation.confidence,
        JSON.stringify(relation.provenance), JSON.stringify(relation.evidenceRefs)
      );
      this.#db.prepare("UPDATE store_meta SET value=CAST(value AS INTEGER)+1 WHERE key='revision'").run();
    });
    transaction();
    return structuredClone(relation);
  }

  reviewRelation(id, decision = {}) {
    const operation = this.#writeQueue.then(() => this.#reviewRelation(id, decision));
    this.#writeQueue = operation.catch(() => {});
    return operation;
  }

  async #reviewRelation(id, decision) {
    this.#assertOpen();
    nonEmpty(id, "relation id");
    if (!decision || typeof decision !== "object" || Array.isArray(decision)) {
      throw new Error("relation review decision is required");
    }
    if (!["validated", "rejected"].includes(decision.status)) {
      throw new Error("review status must be validated or rejected");
    }
    if (!decision.provenance || !["direct_observation", "user_input", "experiment", "external_reference"].includes(decision.provenance.sourceType)) {
      throw new Error("review provenance must come from an observation, user input, experiment or external reference");
    }
    if (!Array.isArray(decision.evidenceRefs) || decision.evidenceRefs.length === 0) {
      throw new Error("relation review requires at least one evidence reference");
    }

    const transaction = this.#db.transaction(() => {
      const row = this.#db.prepare("SELECT * FROM knowledge_relations WHERE relation_id=?").get(id);
      if (!row) throw new Error("knowledge relation not found: " + id);
      if (row.status !== "proposed") throw new Error("only proposed relations can be reviewed");
      const current = decodeRelation(row);
      const reviewed = normaliseRelation({
        ...current,
        status: decision.status,
        confidence: decision.confidence,
        provenance: decision.provenance,
        evidenceRefs: decision.evidenceRefs
      });
      const result = this.#db.prepare(`
        UPDATE knowledge_relations
        SET status=?, confidence=?, provenance_json=?, evidence_refs_json=?
        WHERE relation_id=? AND status='proposed'
      `).run(
        reviewed.status,
        reviewed.confidence,
        JSON.stringify(reviewed.provenance),
        JSON.stringify(reviewed.evidenceRefs),
        id
      );
      if (result.changes !== 1) throw new Error("relation was reviewed concurrently");
      this.#db.prepare("UPDATE store_meta SET value=CAST(value AS INTEGER)+1 WHERE key='revision'").run();
      return reviewed;
    });
    return structuredClone(transaction());
  }

  getRelation(id) {
    this.#assertOpen();
    return decodeRelation(this.#db.prepare("SELECT * FROM knowledge_relations WHERE relation_id=?").get(id));
  }

  listRelations() {
    this.#assertOpen();
    return this.#db.prepare("SELECT * FROM knowledge_relations ORDER BY relation_id").all().map(decodeRelation);
  }

  getRelationsFor(id) {
    this.#assertOpen();
    if (!this.#db.prepare("SELECT 1 FROM knowledge_records WHERE id=?").get(id)) {
      throw new Error("knowledge item not found: " + id);
    }
    return this.#db.prepare(
      "SELECT * FROM knowledge_relations WHERE from_id=? OR to_id=? ORDER BY relation_id"
    ).all(id, id).map(decodeRelation);
  }

  get(id) {
    this.#assertOpen();
    return decode(this.#db.prepare("SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE id=?").get(id));
  }

  listPage({ afterSequence = 0, limit = 100 } = {}) {
    this.#assertOpen();
    if (!Number.isInteger(afterSequence) || afterSequence < 0) throw new Error("afterSequence must be non-negative");
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("limit must be between 1 and 10000");
    const rows = this.#db.prepare(
      "SELECT sequence,id,content,created_at,metadata_json FROM knowledge_records WHERE sequence>? ORDER BY sequence LIMIT ?"
    ).all(afterSequence, limit);
    return {
      records: rows.map(decode),
      nextCursor: rows.length === limit ? Number(rows[rows.length - 1].sequence) : null
    };
  }

  list({ limit, afterSequence = 0 } = {}) {
    this.#assertOpen();
    if (!Number.isInteger(afterSequence) || afterSequence < 0) throw new Error("afterSequence must be non-negative");
    let rows;
    if (limit === undefined) {
      rows = this.#db.prepare(
        "SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE sequence>? ORDER BY sequence"
      ).all(afterSequence);
    } else {
      if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("limit must be between 1 and 10000");
      rows = this.#db.prepare(
        "SELECT id,content,created_at,metadata_json FROM knowledge_records WHERE sequence>? ORDER BY sequence LIMIT ?"
      ).all(afterSequence, limit);
    }
    return rows.map(decode);
  }

  async close() {
    await this.#writeQueue;
    this.#assertOpen();
    this.#db.close();
    this.#db = null;
    this.#closed = true;
  }

  #assertOpen() {
    if (this.#closed || !this.#db) throw new Error("knowledge store is not open");
  }
}
