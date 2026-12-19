import Database from "better-sqlite3";
import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

const SOURCE_TYPES = new Set([
  "direct_observation", "user_input", "experiment", "external_reference", "system_inference", "imported_knowledge"
]);
const MAX_CONTENT_BYTES = 1_048_576;
const clone = value => structuredClone(value);

function required(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " must be a non-empty string");
  return value.trim();
}
function timestamp(value, label) {
  const input = required(value, label);
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.(\\d+))?(Z|[+-](\\d{2}):(\\d{2}))$/.exec(input);
  if (!match) throw new Error(label + " must be an ISO-8601 timestamp with an explicit timezone");
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, , zone, offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  const offsetHour = offsetHourText === undefined ? 0 : Number(offsetHourText);
  const offsetMinute = offsetMinuteText === undefined ? 0 : Number(offsetMinuteText);
  if (month < 1 || month > 12 || day < 1 || day > (daysInMonth ?? 0) ||
      hour > 23 || minute > 59 || second > 59 ||
      (zone !== "Z" && (offsetHour > 23 || offsetMinute > 59)) ||
      !Number.isFinite(Date.parse(input))) {
    throw new Error(label + " must be a valid ISO-8601 calendar timestamp");
  }
  return new Date(input).toISOString();
}
function jsonObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(label + " must be an object");
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw new Error(label + " must be a plain JSON object");
  let encoded;
  try { encoded = JSON.stringify(value); } catch { throw new Error(label + " must be JSON serializable"); }
  if (encoded === undefined) throw new Error(label + " must be JSON serializable");
  return encoded;
}
function digest(content) {
  return createHash("sha256").update(content, "utf8").digest("hex");
}
function decode(row) {
  return row ? {
    id: row.evidence_id,
    sourceType: row.source_type,
    sourceRef: row.source_ref,
    capturedAt: row.captured_at,
    recordedAt: row.recorded_at,
    mediaType: row.media_type,
    content: row.content,
    sha256: row.sha256,
    metadata: JSON.parse(row.metadata_json)
  } : null;
}

/**
 * E004.3 evidence ledger. It shares the E004.1P SQLite database but owns
 * append-only evidence and explicit knowledge/relation attachment tables.
 * Evidence payloads are bounded UTF-8 text; large binary artifacts remain external.
 */
export class SqliteEvidenceLedger {
  #filePath;
  #db = null;
  #writeQueue = Promise.resolve();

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
      const requiredTables = new Set(db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('knowledge_records','knowledge_relations')"
      ).all().map(row => row.name));
      if (!requiredTables.has("knowledge_records") || !requiredTables.has("knowledge_relations")) {
        throw new Error("E004.1P knowledge_records and knowledge_relations must exist before opening E004.3");
      }
      db.transaction(() => db.exec(`
        CREATE TABLE IF NOT EXISTS evidence_records(
          evidence_id TEXT PRIMARY KEY,
          source_type TEXT NOT NULL CHECK(source_type IN ('direct_observation','user_input','experiment','external_reference','system_inference','imported_knowledge')),
          source_ref TEXT NOT NULL,
          captured_at TEXT NOT NULL,
          recorded_at TEXT NOT NULL,
          media_type TEXT NOT NULL,
          content TEXT NOT NULL,
          sha256 TEXT NOT NULL CHECK(length(sha256)=64),
          metadata_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS knowledge_record_evidence(
          knowledge_id TEXT NOT NULL,
          evidence_id TEXT NOT NULL,
          role TEXT NOT NULL,
          linked_at TEXT NOT NULL,
          PRIMARY KEY(knowledge_id,evidence_id),
          FOREIGN KEY(knowledge_id) REFERENCES knowledge_records(id) ON DELETE CASCADE,
          FOREIGN KEY(evidence_id) REFERENCES evidence_records(evidence_id) ON DELETE RESTRICT
        );
        CREATE TABLE IF NOT EXISTS knowledge_relation_evidence(
          relation_id TEXT NOT NULL,
          evidence_id TEXT NOT NULL,
          role TEXT NOT NULL,
          linked_at TEXT NOT NULL,
          PRIMARY KEY(relation_id,evidence_id),
          FOREIGN KEY(relation_id) REFERENCES knowledge_relations(relation_id) ON DELETE CASCADE,
          FOREIGN KEY(evidence_id) REFERENCES evidence_records(evidence_id) ON DELETE RESTRICT
        );
        CREATE INDEX IF NOT EXISTS evidence_source_ref ON evidence_records(source_ref);
        CREATE INDEX IF NOT EXISTS knowledge_record_evidence_evidence ON knowledge_record_evidence(evidence_id);
        CREATE INDEX IF NOT EXISTS knowledge_relation_evidence_evidence ON knowledge_relation_evidence(evidence_id);
        CREATE TRIGGER IF NOT EXISTS evidence_records_no_update
          BEFORE UPDATE ON evidence_records BEGIN SELECT RAISE(ABORT,'evidence records are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS evidence_records_no_delete
          BEFORE DELETE ON evidence_records BEGIN SELECT RAISE(ABORT,'evidence records are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS knowledge_record_evidence_no_update
          BEFORE UPDATE ON knowledge_record_evidence BEGIN SELECT RAISE(ABORT,'evidence links are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS knowledge_record_evidence_no_delete
          BEFORE DELETE ON knowledge_record_evidence BEGIN SELECT RAISE(ABORT,'evidence links are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS knowledge_relation_evidence_no_update
          BEFORE UPDATE ON knowledge_relation_evidence BEGIN SELECT RAISE(ABORT,'evidence links are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS knowledge_relation_evidence_no_delete
          BEFORE DELETE ON knowledge_relation_evidence BEGIN SELECT RAISE(ABORT,'evidence links are immutable'); END;
      `))();
      const schemaTables = new Set(db.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('evidence_records','knowledge_record_evidence','knowledge_relation_evidence')"
      ).all().map(row => row.name));
      if (schemaTables.size !== 3) throw new Error("E004.3 schema validation failed after migration");
      const foreignKeyViolations = db.pragma("foreign_key_check");
      if (foreignKeyViolations.length) throw new Error("E004.3 schema contains foreign-key violations");
      this.#db = db;
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  addEvidence(input = {}) {
    const operation = this.#writeQueue.then(() => {
      this.#assertOpen();
      const id = input.id === undefined ? randomUUID() : required(input.id, "evidence id");
      if (!SOURCE_TYPES.has(input.sourceType)) throw new Error("unsupported evidence sourceType");
      const sourceRef = required(input.sourceRef, "sourceRef");
      const capturedAt = timestamp(input.capturedAt, "capturedAt");
      const recordedAt = timestamp(input.recordedAt ?? new Date().toISOString(), "recordedAt");
      const mediaType = required(input.mediaType ?? "text/plain", "mediaType");
      if (typeof input.content !== "string" || !input.content.length) throw new Error("content must be a non-empty string");
      if (Buffer.byteLength(input.content, "utf8") > MAX_CONTENT_BYTES) throw new Error("evidence content exceeds 1 MiB limit");
      const metadataJson = jsonObject(input.metadata ?? {}, "metadata");
      const sha256 = digest(input.content);
      this.#db.prepare(`
        INSERT INTO evidence_records(evidence_id,source_type,source_ref,captured_at,recorded_at,media_type,content,sha256,metadata_json)
        VALUES(?,?,?,?,?,?,?,?,?)
      `).run(id,input.sourceType,sourceRef,capturedAt,recordedAt,mediaType,input.content,sha256,metadataJson);
      return decode(this.#db.prepare("SELECT * FROM evidence_records WHERE evidence_id=?").get(id));
    });
    this.#writeQueue = operation.catch(() => {});
    return operation.then(clone);
  }

  getEvidence(id) {
    this.#assertOpen();
    return clone(decode(this.#db.prepare("SELECT * FROM evidence_records WHERE evidence_id=?").get(required(id,"evidence id"))));
  }

  listEvidence({ sourceRef, limit = 100 } = {}) {
    this.#assertOpen();
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000) throw new Error("limit must be between 1 and 10000");
    if (sourceRef !== undefined) {
      return this.#db.prepare("SELECT * FROM evidence_records WHERE source_ref=? ORDER BY recorded_at,evidence_id LIMIT ?")
        .all(required(sourceRef,"sourceRef"),limit).map(row => clone(decode(row)));
    }
    return this.#db.prepare("SELECT * FROM evidence_records ORDER BY recorded_at,evidence_id LIMIT ?")
      .all(limit).map(row => clone(decode(row)));
  }

  verifyEvidence(id, suppliedContent) {
    this.#assertOpen();
    const evidence = this.getEvidence(id);
    if (!evidence) return { exists: false, verified: false, expectedSha256: null, actualSha256: null };
    const content = suppliedContent === undefined ? evidence.content : suppliedContent;
    if (typeof content !== "string") throw new Error("verification content must be a string");
    const actualSha256 = digest(content);
    return { exists: true, verified: actualSha256 === evidence.sha256, expectedSha256: evidence.sha256, actualSha256 };
  }

  linkEvidenceToKnowledge(knowledgeId, evidenceId, { role = "supports", linkedAt = new Date().toISOString() } = {}) {
    return this.#link("knowledge_record_evidence","knowledge_id",knowledgeId,evidenceId,role,linkedAt);
  }

  linkEvidenceToRelation(relationId, evidenceId, { role = "supports", linkedAt = new Date().toISOString() } = {}) {
    return this.#link("knowledge_relation_evidence","relation_id",relationId,evidenceId,role,linkedAt);
  }

  #link(table, ownerColumn, ownerId, evidenceId, role, linkedAt) {
    const operation = this.#writeQueue.then(() => {
      this.#assertOpen();
      const owner = required(ownerId, ownerColumn);
      const evidence = required(evidenceId, "evidence id");
      const linkRole = required(role, "role");
      const when = timestamp(linkedAt,"linkedAt");
      const ownerTable = ownerColumn === "knowledge_id" ? "knowledge_records" : "knowledge_relations";
      const ownerKey = ownerColumn === "knowledge_id" ? "id" : "relation_id";
      if (!this.#db.prepare("SELECT 1 FROM " + ownerTable + " WHERE " + ownerKey + "=?").get(owner)) {
        throw new Error("knowledge target not found: " + owner);
      }
      if (!this.#db.prepare("SELECT 1 FROM evidence_records WHERE evidence_id=?").get(evidence)) {
        throw new Error("evidence not found: " + evidence);
      }
      this.#db.prepare("INSERT INTO " + table + "(" + ownerColumn + ",evidence_id,role,linked_at) VALUES(?,?,?,?)")
        .run(owner,evidence,linkRole,when);
      return { ownerId: owner, evidenceId: evidence, role: linkRole, linkedAt: when };
    });
    this.#writeQueue = operation.catch(() => {});
    return operation.then(clone);
  }

  listEvidenceForKnowledge(knowledgeId) {
    this.#assertOpen();
    return this.#db.prepare(`
      SELECT e.*,l.role,l.linked_at AS linked_at FROM knowledge_record_evidence l
      JOIN evidence_records e ON e.evidence_id=l.evidence_id WHERE l.knowledge_id=?
      ORDER BY e.evidence_id
    `).all(required(knowledgeId,"knowledge id")).map(row => ({ ...decode(row), role: row.role, linkedAt: row.linked_at }));
  }

  listEvidenceForRelation(relationId) {
    this.#assertOpen();
    return this.#db.prepare(`
      SELECT e.*,l.role,l.linked_at AS linked_at FROM knowledge_relation_evidence l
      JOIN evidence_records e ON e.evidence_id=l.evidence_id WHERE l.relation_id=?
      ORDER BY e.evidence_id
    `).all(required(relationId,"relation id")).map(row => ({ ...decode(row), role: row.role, linkedAt: row.linked_at }));
  }

  #assertOpen() {
    if (!this.#db) throw new Error("evidence ledger is not open");
  }

  async close() {
    await this.#writeQueue;
    this.#assertOpen();
    this.#db.close();
    this.#db = null;
  }
}
