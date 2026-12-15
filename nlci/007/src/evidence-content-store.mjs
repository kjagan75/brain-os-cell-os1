import { createHash, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const MAX_CONTENT_BYTES = 1024 * 1024;
const CONTENT_TYPE = "text/plain; charset=utf-8";

function requiredString(value, name) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(name + " must be a non-empty string");
  }
  return value;
}

function canonicalTimestamp(value) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) {
    throw new TypeError("capturedAt must be an ISO-8601 date-time with timezone");
  }
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const calendar = new Date(0);
  calendar.setUTCHours(0, 0, 0, 0);
  calendar.setUTCFullYear(year, month - 1, day);
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 ||
      calendar.getUTCDate() !== day || !Number.isFinite(Date.parse(value))) {
    throw new TypeError("capturedAt must be a valid calendar date-time");
  }
  return new Date(value).toISOString();
}

function digest(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function freeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function normalizeRecord(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("evidence content record is required");
  }
  const evidenceId = requiredString(input.evidenceId, "evidenceId");
  const sourceRef = requiredString(input.sourceRef, "sourceRef");
  if (typeof input.content !== "string" || input.content.length === 0) {
    throw new TypeError("content must be a non-empty string");
  }
  const contentBytes = Buffer.byteLength(input.content, "utf8");
  if (contentBytes > MAX_CONTENT_BYTES) {
    throw new RangeError("content exceeds the 1 MiB UTF-8 payload limit");
  }
  return {
    evidenceId,
    content: input.content,
    contentType: CONTENT_TYPE,
    sourceRef,
    capturedAt: canonicalTimestamp(input.capturedAt),
    contentSha256: digest(input.content)
  };
}

function rowToRecord(row) {
  const actual = digest(row.content);
  const expected = Buffer.from(row.content_sha256, "hex");
  const received = Buffer.from(actual, "hex");
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    throw new Error("evidence content integrity check failed for " + row.evidence_id);
  }
  return freeze({
    evidenceId: row.evidence_id,
    content: row.content,
    contentType: row.content_type,
    sourceRef: row.source_ref,
    capturedAt: row.captured_at,
    contentSha256: row.content_sha256
  });
}

/**
 * Append-only text payload store for NLCI evidence.
 * Hashes establish byte-level integrity only, not authenticity or truth.
 */
export class NLCIEvidenceContentStore {
  #db;
  #closed = false;
  #insert;
  #get;
  #list;
  #count;
  #metadata;

  constructor({ databasePath } = {}) {
    if (typeof databasePath !== "string" || databasePath.trim().length === 0) {
      throw new TypeError("databasePath must be a non-empty path");
    }
    this.#db = new DatabaseSync(databasePath);
    this.#db.exec("PRAGMA foreign_keys = ON");
    this.#db.prepare("SELECT id FROM nlci_evidence LIMIT 0");
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS nlci_evidence_content (
        evidence_id TEXT PRIMARY KEY NOT NULL,
        content TEXT NOT NULL,
        content_type TEXT NOT NULL CHECK (content_type = 'text/plain; charset=utf-8'),
        source_ref TEXT NOT NULL,
        captured_at TEXT NOT NULL,
        content_sha256 TEXT NOT NULL CHECK (length(content_sha256) = 64),
        FOREIGN KEY (evidence_id) REFERENCES nlci_evidence(id)
      ) STRICT;
    `);
    this.#insert = this.#db.prepare(
      "INSERT INTO nlci_evidence_content (evidence_id, content, content_type, source_ref, captured_at, content_sha256) VALUES (?, ?, ?, ?, ?, ?)"
    );
    this.#get = this.#db.prepare(
      "SELECT evidence_id, content, content_type, source_ref, captured_at, content_sha256 FROM nlci_evidence_content WHERE evidence_id = ?"
    );
    this.#list = this.#db.prepare(
      "SELECT evidence_id, content, content_type, source_ref, captured_at, content_sha256 FROM nlci_evidence_content ORDER BY evidence_id COLLATE BINARY"
    );
    this.#count = this.#db.prepare("SELECT COUNT(*) AS count FROM nlci_evidence_content");
    this.#metadata = this.#db.prepare("SELECT source_ref FROM nlci_evidence WHERE id = ?");
  }

  #assertOpen() {
    if (this.#closed) throw new Error("evidence content store is closed");
  }

  addEvidenceContent(input) {
    this.#assertOpen();
    const item = normalizeRecord(input);
    const metadata = this.#metadata.get(item.evidenceId);
    if (!metadata) throw new Error("NLCI-006 evidence metadata record does not exist: " + item.evidenceId);
    if (metadata.source_ref !== item.sourceRef) {
      throw new Error("evidence content sourceRef must match its NLCI-006 metadata record");
    }
    this.#insert.run(
      item.evidenceId, item.content, item.contentType,
      item.sourceRef, item.capturedAt, item.contentSha256
    );
    return freeze(structuredClone(item));
  }

  getEvidenceContent(evidenceId) {
    this.#assertOpen();
    const key = requiredString(evidenceId, "evidenceId");
    const row = this.#get.get(key);
    return row ? rowToRecord(row) : null;
  }

  listEvidenceContent() {
    this.#assertOpen();
    return this.#list.all().map(rowToRecord);
  }

  get contentCount() {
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

export function openNLCIEvidenceContentStore(options) {
  return new NLCIEvidenceContentStore(options);
}
