import Database from "better-sqlite3";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { enableWalMode } from "./sqlite-pragmas.mjs";

const clone = value => structuredClone(value);
const parse = value => JSON.parse(value);

function knowledgeFromRow(row) {
  const metadata = parse(row.metadata_json);
  return {
    id: row.id,
    content: row.content,
    kind: metadata.kind,
    status: metadata.status,
    confidence: metadata.confidence,
    tags: metadata.tags,
    provenance: metadata.provenance,
    evidenceRefs: metadata.evidenceRefs
  };
}

function knowledgeMetadata(record) {
  return JSON.stringify({
    kind: record.kind,
    status: record.status,
    confidence: record.confidence,
    tags: record.tags,
    provenance: record.provenance,
    evidenceRefs: record.evidenceRefs
  });
}

/**
 * Durable P2 ingestion repository. It shares the E004.1P SQLite database and
 * writes accepted-record markers plus E004.2B knowledge rows in one transaction.
 * The knowledge rows use the existing shared knowledge_records table.
 */
export class SqliteIngestionRepository {
  #filePath;
  #busyTimeoutMs;
  #db = null;

  constructor({ filePath, busyTimeoutMs = 10000 } = {}) {
    if (typeof filePath !== "string" || !filePath.trim()) throw new Error("filePath is required");
    if (!Number.isInteger(busyTimeoutMs) || busyTimeoutMs < 0) throw new Error("invalid busyTimeoutMs");
    this.#filePath = filePath;
    this.#busyTimeoutMs = busyTimeoutMs;
  }

  async open() {
    if (this.#db) return this;
    await mkdir(dirname(this.#filePath), { recursive: true });
    const db = new Database(this.#filePath);
    try {
      db.pragma("busy_timeout = " + this.#busyTimeoutMs);
      await enableWalMode(db);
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
        CREATE TABLE IF NOT EXISTS brain_os_ingestion_runs(
          run_id TEXT PRIMARY KEY,
          source_id TEXT NOT NULL,
          input_fingerprint TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS brain_os_ingestion_records(
          record_id TEXT PRIMARY KEY,
          fingerprint TEXT NOT NULL,
          source_id TEXT NOT NULL,
          language TEXT,
          accepted_at TEXT NOT NULL,
          knowledge_ids_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS brain_os_ingestion_quarantine(
          quarantine_id INTEGER PRIMARY KEY AUTOINCREMENT,
          run_id TEXT NOT NULL,
          source_id TEXT NOT NULL,
          record_index INTEGER NOT NULL,
          record_id TEXT,
          reason TEXT NOT NULL,
          record_json TEXT,
          quarantined_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS brain_os_ingestion_quarantine_run
          ON brain_os_ingestion_quarantine(run_id, quarantine_id);
      `);
      db.transaction(() => {
        db.prepare("INSERT OR IGNORE INTO store_meta(key,value) VALUES('schema_version','1')").run();
        db.prepare("INSERT OR IGNORE INTO store_meta(key,value) VALUES('revision','0')").run();
      })();
      this.#db = db;
      return this;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  async getRun(runId) {
    this.#assertOpen();
    const row = this.#db.prepare("SELECT payload_json FROM brain_os_ingestion_runs WHERE run_id=?").get(runId);
    return row ? parse(row.payload_json) : null;
  }

  async saveRun(run) {
    this.#assertOpen();
    const payload = JSON.stringify(run);
    this.#db.prepare(`
      INSERT INTO brain_os_ingestion_runs(run_id,source_id,input_fingerprint,payload_json,updated_at)
      VALUES(?,?,?,?,?)
      ON CONFLICT(run_id) DO UPDATE SET
        source_id=excluded.source_id,
        input_fingerprint=excluded.input_fingerprint,
        payload_json=excluded.payload_json,
        updated_at=excluded.updated_at
    `).run(run.runId, run.sourceId, run.inputFingerprint, payload, run.updatedAt);
  }

  async getRecord(recordId) {
    this.#assertOpen();
    const row = this.#db.prepare("SELECT * FROM brain_os_ingestion_records WHERE record_id=?").get(recordId);
    if (!row) return null;
    const ids = parse(row.knowledge_ids_json);
    const knowledgeRecords = ids.map(id => {
      const knowledge = this.#db.prepare("SELECT id,content,metadata_json FROM knowledge_records WHERE id=?").get(id);
      if (!knowledge) throw new Error("accepted ingestion record references missing shared knowledge: " + id);
      return knowledgeFromRow(knowledge);
    });
    return {
      recordId: row.record_id,
      fingerprint: row.fingerprint,
      sourceId: row.source_id,
      language: row.language,
      acceptedAt: row.accepted_at,
      knowledgeIds: ids,
      knowledgeRecords
    };
  }

  async saveRecord(record) {
    this.#assertOpen();
    if (!Array.isArray(record.knowledgeRecords) || record.knowledgeRecords.length === 0) {
      throw new Error("knowledgeRecords are required for durable ingestion");
    }
    const acceptedAt = record.acceptedAt ?? new Date().toISOString();
    const transaction = this.#db.transaction(() => {
      const existing = this.#db.prepare("SELECT fingerprint FROM brain_os_ingestion_records WHERE record_id=?").get(record.recordId);
      if (existing) {
        if (existing.fingerprint !== record.fingerprint) throw new Error("recordId conflict: stored content differs");
        return;
      }

      let inserted = 0;
      const insertKnowledge = this.#db.prepare(`
        INSERT OR IGNORE INTO knowledge_records(id,content,created_at,metadata_json)
        VALUES(?,?,?,?)
      `);
      const readKnowledge = this.#db.prepare("SELECT content,metadata_json FROM knowledge_records WHERE id=?");
      const knowledgeIds = [];
      for (const knowledge of record.knowledgeRecords) {
        const metadataJson = knowledgeMetadata(knowledge);
        const result = insertKnowledge.run(
          knowledge.id, knowledge.content, knowledge.provenance.recordedAt, metadataJson
        );
        const stored = readKnowledge.get(knowledge.id);
        if (!stored || stored.content !== knowledge.content || stored.metadata_json !== metadataJson) {
          throw new Error("shared knowledge id conflict: " + knowledge.id);
        }
        inserted += result.changes;
        knowledgeIds.push(knowledge.id);
      }
      if (inserted) {
        this.#db.prepare("UPDATE store_meta SET value=CAST(value AS INTEGER)+? WHERE key='revision'").run(inserted);
      }
      this.#db.prepare(`
        INSERT INTO brain_os_ingestion_records(
          record_id,fingerprint,source_id,language,accepted_at,knowledge_ids_json
        ) VALUES(?,?,?,?,?,?)
      `).run(
        record.recordId, record.fingerprint, record.sourceId, record.language ?? null,
        acceptedAt, JSON.stringify(knowledgeIds)
      );
    });
    transaction();
  }

  async quarantine(item) {
    this.#assertOpen();
    this.#db.prepare(`
      INSERT INTO brain_os_ingestion_quarantine(
        run_id,source_id,record_index,record_id,reason,record_json,quarantined_at
      ) VALUES(?,?,?,?,?,?,?)
    `).run(
      item.runId, item.sourceId, item.index, item.recordId ?? null, item.reason,
      item.record === undefined ? null : JSON.stringify(item.record), item.quarantinedAt
    );
  }

  async listRecords() {
    this.#assertOpen();
    const rows = this.#db.prepare("SELECT record_id FROM brain_os_ingestion_records ORDER BY record_id").all();
    return rows.map(row => {
      const ids = parse(this.#db.prepare("SELECT knowledge_ids_json FROM brain_os_ingestion_records WHERE record_id=?").get(row.record_id).knowledge_ids_json);
      const base = this.#db.prepare("SELECT * FROM brain_os_ingestion_records WHERE record_id=?").get(row.record_id);
      const knowledgeRecords = ids.map(id => {
        const knowledge = this.#db.prepare("SELECT id,content,metadata_json FROM knowledge_records WHERE id=?").get(id);
        if (!knowledge) throw new Error("accepted ingestion record references missing shared knowledge: " + id);
        return knowledgeFromRow(knowledge);
      });
      return {
        recordId: base.record_id, fingerprint: base.fingerprint, sourceId: base.source_id,
        language: base.language, acceptedAt: base.accepted_at, knowledgeIds: ids, knowledgeRecords
      };
    });
  }

  async listQuarantine() {
    this.#assertOpen();
    return this.#db.prepare(`
      SELECT run_id,source_id,record_index,record_id,reason,record_json,quarantined_at
      FROM brain_os_ingestion_quarantine ORDER BY quarantine_id
    `).all().map(row => ({
      runId: row.run_id, sourceId: row.source_id, index: row.record_index,
      recordId: row.record_id, reason: row.reason,
      record: row.record_json === null ? null : parse(row.record_json),
      quarantinedAt: row.quarantined_at
    }));
  }

  async close() {
    this.#assertOpen();
    this.#db.close();
    this.#db = null;
  }

  #assertOpen() {
    if (!this.#db) throw new Error("SQLite ingestion repository is not open");
  }
}
