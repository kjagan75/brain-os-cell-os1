import { createHash, randomUUID } from "node:crypto";
import { mkdir, open as openFile, readFile, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";

const FORMAT = "brain-os-knowledge-store";
const SCHEMA_VERSION = 1;

function digest(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function validatePayload(payload) {
  if (!payload || payload.format !== FORMAT) throw new Error("invalid knowledge store format");
  if (payload.schemaVersion !== SCHEMA_VERSION) throw new Error("unsupported knowledge store schema version");
  if (!Number.isInteger(payload.revision) || payload.revision < 0) throw new Error("invalid store revision");
  if (!Array.isArray(payload.records)) throw new Error("invalid knowledge records");
  const ids = new Set();
  for (const record of payload.records) {
    if (!record || typeof record.id !== "string" || !record.id ||
        typeof record.content !== "string" || !record.content.trim() ||
        typeof record.createdAt !== "string" ||
        !record.metadata || typeof record.metadata !== "object" || Array.isArray(record.metadata)) {
      throw new Error("invalid knowledge record");
    }
    if (ids.has(record.id)) throw new Error("duplicate knowledge record id");
    ids.add(record.id);
  }
}
function serializableMetadata(metadata) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error("metadata must be a plain JSON object");
  }
  let encoded;
  try { encoded = JSON.stringify(metadata); } catch { throw new Error("metadata must be JSON serializable"); }
  if (encoded === undefined || JSON.parse(encoded) === null) throw new Error("metadata must be JSON serializable");
  const prototype = Object.getPrototypeOf(metadata);
  if (prototype !== Object.prototype && prototype !== null) throw new Error("metadata must be a plain JSON object");
  return JSON.parse(encoded);
}

export class PersistentKnowledgeStore {
  #filePath;
  #state = null;
  #closed = false;
  #writeQueue = Promise.resolve();

  constructor({ filePath } = {}) {
    if (typeof filePath !== "string" || !filePath.trim()) throw new Error("filePath is required");
    this.#filePath = filePath;
  }

  get revision() { this.#assertOpen(); return this.#state.revision; }
  get count() { this.#assertOpen(); return this.#state.records.length; }

  async open() {
    if (this.#state && !this.#closed) return this;
    this.#closed = false;
    let raw;
    try {
      raw = await readFile(this.#filePath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      const initial = { format: FORMAT, schemaVersion: SCHEMA_VERSION, revision: 0, records: [] };
      await this.#persist(initial);
      this.#state = initial;
      return this;
    }
    let envelope;
    try { envelope = JSON.parse(raw); } catch { throw new Error("knowledge store file is not valid JSON"); }
    if (!envelope || typeof envelope !== "object" || !envelope.payload || typeof envelope.checksum !== "string") {
      throw new Error("invalid knowledge store envelope");
    }
    if (digest(envelope.payload) !== envelope.checksum) throw new Error("knowledge store checksum mismatch");
    validatePayload(envelope.payload);
    this.#state = envelope.payload;
    return this;
  }

  add(options = {}) {
    const operation = this.#writeQueue.then(() => this.#addRecord(options));
    this.#writeQueue = operation.catch(() => {});
    return operation;
  }

  async #addRecord({ id = randomUUID(), content, metadata = {} } = {}) {
    this.#assertOpen();
    if (typeof id !== "string" || !id.trim()) throw new Error("id must be a non-empty string");
    if (this.#state.records.some(record => record.id === id)) throw new Error("duplicate knowledge record id");
    if (typeof content !== "string" || !content.trim()) throw new Error("content must be a non-empty string");
    const safeMetadata = serializableMetadata(metadata);
    const record = { id, content, createdAt: new Date().toISOString(), metadata: safeMetadata };
    const next = { ...this.#state, revision: this.#state.revision + 1,
      records: [...this.#state.records, record] };
    await this.#persist(next);
    this.#state = next;
    return clone(record);
  }

  get(id) {
    this.#assertOpen();
    const record = this.#state.records.find(item => item.id === id);
    return record ? clone(record) : null;
  }

  list() {
    this.#assertOpen();
    return clone(this.#state.records);
  }

  async close() {
    await this.#writeQueue;
    this.#assertOpen();
    this.#closed = true;
    this.#state = null;
  }

  #assertOpen() {
    if (this.#closed || !this.#state) throw new Error("knowledge store is not open");
  }

  async #persist(payload) {
    await mkdir(dirname(this.#filePath), { recursive: true });
    const envelope = { payload, checksum: digest(payload) };
    const temporaryPath = this.#filePath + "." + randomUUID() + ".tmp";
    let handle;
    try {
      handle = await openFile(temporaryPath, "wx", 0o600);
      await handle.writeFile(JSON.stringify(envelope, null, 2) + "\n", "utf8");
      await handle.sync();
      await handle.close();
      handle = null;
      await rename(temporaryPath, this.#filePath);
    } finally {
      if (handle) await handle.close().catch(() => {});
      await unlink(temporaryPath).catch(() => {});
    }
  }
}
