import { DatabaseSync } from "node:sqlite";

const STANCES = new Set(["supports", "contradicts", "contextual", "unknown"]);

function nonEmpty(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(label + " must be a non-empty string");
  }
  return value.trim();
}

function validTimestamp(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) {
    throw new TypeError("recordedAt must be an ISO-8601 date-time with timezone");
  }
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day || !Number.isFinite(Date.parse(value))) {
    throw new TypeError("recordedAt must be a valid calendar date-time");
  }
  return new Date(value).toISOString();
}

function normalizeEvidence(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("evidence record is required");
  }
  if (!STANCES.has(input.stance)) throw new TypeError("unsupported evidence stance");
  return {
    id: nonEmpty(input.id, "id"),
    knowledgeId: nonEmpty(input.knowledgeId, "knowledgeId"),
    stance: input.stance,
    sourceType: nonEmpty(input.sourceType, "sourceType"),
    sourceRef: nonEmpty(input.sourceRef, "sourceRef"),
    recordedAt: validTimestamp(input.recordedAt)
  };
}

const clone = value => structuredClone(value);
const freezeDeep = value => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
};

/**
 * NLCI-owned append-only SQLite evidence registry.
 * It implements the read-only listEvidence() adapter consumed by NLCI-005.
 * Evidence text and truth are deliberately outside this registry contract.
 */
export class NLCIEvidenceRegistry {
  #db;
  #closed = false;

  constructor({ databasePath } = {}) {
    if (typeof databasePath !== "string" || databasePath.trim().length === 0) {
      throw new TypeError("databasePath must be a non-empty path (use :memory: for tests)");
    }
    this.#db = new DatabaseSync(databasePath);
    this.#db.exec("PRAGMA foreign_keys = ON");
    const version = this.#db.prepare("PRAGMA user_version").get().user_version;
    if (version !== 0 && version !== 1) {
      this.#db.close();
      this.#closed = true;
      throw new Error("unsupported NLCI evidence registry schema version: " + version);
    }
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS nlci_evidence (
        id TEXT PRIMARY KEY NOT NULL,
        knowledge_id TEXT NOT NULL,
        stance TEXT NOT NULL CHECK (stance IN ('supports', 'contradicts', 'contextual', 'unknown')),
        source_type TEXT NOT NULL,
        source_ref TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS nlci_evidence_knowledge_id_idx
        ON nlci_evidence (knowledge_id, id);
    `);
    this.#db.exec("PRAGMA user_version = 1");
    this.#insert = this.#db.prepare(
      "INSERT INTO nlci_evidence (id, knowledge_id, stance, source_type, source_ref, recorded_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    this.#get = this.#db.prepare(
      "SELECT id, knowledge_id, stance, source_type, source_ref, recorded_at FROM nlci_evidence WHERE id = ?"
    );
    this.#list = this.#db.prepare(
      "SELECT id, knowledge_id, stance, source_type, source_ref, recorded_at FROM nlci_evidence ORDER BY id COLLATE BINARY"
    );
    this.#count = this.#db.prepare("SELECT COUNT(*) AS count FROM nlci_evidence");
  }

  #insert;
  #get;
  #list;
  #count;

  #assertOpen() {
    if (this.#closed) throw new Error("evidence registry is closed");
  }

  addEvidence(input) {
    this.#assertOpen();
    const item = normalizeEvidence(input);
    this.#insert.run(item.id, item.knowledgeId, item.stance, item.sourceType, item.sourceRef, item.recordedAt);
    return freezeDeep(clone(item));
  }

  getEvidence(id) {
    this.#assertOpen();
    const key = nonEmpty(id, "id");
    const row = this.#get.get(key);
    return row ? freezeDeep({
      id: row.id,
      knowledgeId: row.knowledge_id,
      stance: row.stance,
      sourceType: row.source_type,
      sourceRef: row.source_ref,
      recordedAt: row.recorded_at
    }) : null;
  }

  listEvidence() {
    this.#assertOpen();
    return this.#list.all().map(row => ({
      id: row.id,
      knowledgeId: row.knowledge_id,
      stance: row.stance,
      sourceType: row.source_type,
      sourceRef: row.source_ref,
      recordedAt: row.recorded_at
    })).map(freezeDeep);
  }

  get evidenceCount() {
    this.#assertOpen();
    return this.#count.get().count;
  }

  close() {
    if (!this.#closed) {
      this.#db.close();
      this.#closed = true;
    }
  }
}

export function openNLCIEvidenceRegistry(options) {
  return new NLCIEvidenceRegistry(options);
}
