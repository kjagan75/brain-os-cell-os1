import { createHash } from "node:crypto";

const SOURCE_TYPES = new Set(["corpus", "dictionary", "parallel_text", "human_review", "experiment"]);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

export function contentFingerprint(value) {
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}

export function validateSourceDescriptor(source) {
  const errors = [];
  if (!isObject(source)) return { valid: false, errors: ["source must be an object"] };
  if (!nonEmpty(source.sourceId)) errors.push("sourceId is required");
  if (!nonEmpty(source.name)) errors.push("name is required");
  if (!SOURCE_TYPES.has(source.sourceType)) errors.push("sourceType is unsupported");
  if (!nonEmpty(source.licence)) errors.push("licence is required");
  if (!nonEmpty(source.uri)) errors.push("uri or stable source locator is required");
  if (!nonEmpty(source.register)) errors.push("register is required");
  if (source.languages !== undefined &&
      (!Array.isArray(source.languages) || source.languages.length === 0 ||
       source.languages.some(tag => !nonEmpty(tag) || !isLanguageTag(tag)))) {
    errors.push("languages must be a non-empty array of BCP-47 tags");
  }
  return { valid: errors.length === 0, errors };
}

function isLanguageTag(value) {
  try { return Intl.getCanonicalLocales(value).length === 1; }
  catch { return false; }
}

/** Registry is shared by all BRAIN-OS ingestion capabilities; it stores source metadata, not language memory. */
export class BrainOsSourceRegistry {
  #sources = new Map();

  register(input) {
    const result = validateSourceDescriptor(input);
    if (!result.valid) throw new TypeError(`Invalid source descriptor: ${result.errors.join("; ")}`);
    const source = structuredClone(input);
    source.languages = source.languages?.map(tag => Intl.getCanonicalLocales(tag)[0]).sort();
    const existing = this.#sources.get(source.sourceId);
    if (existing && contentFingerprint(existing) !== contentFingerprint(source)) {
      throw new Error(`sourceId already registered with different metadata: ${source.sourceId}`);
    }
    this.#sources.set(source.sourceId, source);
    return structuredClone(source);
  }

  get(sourceId) {
    const source = this.#sources.get(sourceId);
    return source ? structuredClone(source) : null;
  }

  list() {
    return [...this.#sources.values()].sort((a, b) => a.sourceId.localeCompare(b.sourceId)).map(item => structuredClone(item));
  }
}

/**
 * Minimal repository contract:
 * getRun(runId), saveRun(run), getRecord(recordId), saveRecord(record),
 * quarantine(item). Implementations must make each method durable and atomic
 * for restart-safe operation. The in-memory implementation below is test-only.
 */
export class InMemoryIngestionRepository {
  #runs = new Map();
  #records = new Map();
  #quarantine = [];

  async getRun(runId) {
    const run = this.#runs.get(runId);
    return run ? structuredClone(run) : null;
  }
  async saveRun(run) { this.#runs.set(run.runId, structuredClone(run)); }
  async getRecord(recordId) {
    const record = this.#records.get(recordId);
    return record ? structuredClone(record) : null;
  }
  async saveRecord(record) {
    if (this.#records.has(record.recordId)) throw new Error(`duplicate stored record: ${record.recordId}`);
    this.#records.set(record.recordId, structuredClone(record));
  }
  async quarantine(item) { this.#quarantine.push(structuredClone(item)); }
  async listRecords() { return [...this.#records.values()].map(item => structuredClone(item)); }
  async listQuarantine() { return structuredClone(this.#quarantine); }
}

/**
 * Shared BRAIN-OS ingestion orchestrator. It does not interpret language itself.
 * The registered capability adapter validates/enriches a record and maps its
 * claims into the shared E004 classification interface.
 */
export class BrainOsIngestionPipeline {
  constructor({ sourceRegistry, repository, classificationStore, adaptRecord }) {
    if (!sourceRegistry || typeof sourceRegistry.get !== "function") throw new TypeError("sourceRegistry is required");
    for (const method of ["getRun", "saveRun", "getRecord", "saveRecord", "quarantine"]) {
      if (typeof repository?.[method] !== "function") throw new TypeError(`repository.${method} is required`);
    }
    if (typeof classificationStore?.addRecord !== "function" || typeof classificationStore?.getRecord !== "function") throw new TypeError("shared classificationStore.addRecord and getRecord are required");
    if (typeof adaptRecord !== "function") throw new TypeError("capability adaptRecord function is required");
    this.sourceRegistry = sourceRegistry;
    this.repository = repository;
    this.classificationStore = classificationStore;
    this.adaptRecord = adaptRecord;
  }

  async ingest({ runId, sourceId, records, batchSize = 25 }) {
    if (!nonEmpty(runId)) throw new TypeError("runId is required");
    if (!nonEmpty(sourceId)) throw new TypeError("sourceId is required");
    if (!Array.isArray(records)) throw new TypeError("records must be an array");
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
      throw new RangeError("batchSize must be an integer between 1 and 1000");
    }
    const source = this.sourceRegistry.get(sourceId);
    if (!source) throw new Error(`unregistered source: ${sourceId}`);

    // Rehydrate accepted E004 knowledge from the durable shared repository after restart.
    if (typeof this.repository.listRecords === "function") {
      for (const accepted of await this.repository.listRecords()) {
        for (const knowledgeRecord of accepted.knowledgeRecords ?? []) {
          if (!this.classificationStore.getRecord(knowledgeRecord.id)) {
            this.classificationStore.addRecord(knowledgeRecord);
          }
        }
      }
    }

    const inputFingerprint = contentFingerprint(records);
    let run = await this.repository.getRun(runId);
    if (run && (run.sourceId !== sourceId || run.inputFingerprint !== inputFingerprint)) {
      throw new Error("runId already belongs to a different source or input; use a new runId");
    }
    if (!run) {
      run = {
        runId, sourceId, inputFingerprint, total: records.length,
        cursor: 0, accepted: 0, duplicates: 0, rejected: 0,
        status: "running", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      await this.repository.saveRun(run);
    }

    const end = Math.min(run.cursor + batchSize, records.length);
    for (let index = run.cursor; index < end; index += 1) {
      const input = records[index];
      try {
        if (!isObject(input) || !nonEmpty(input.recordId)) throw new TypeError("recordId is required");
        if (input.provenance?.sourceId !== sourceId) throw new TypeError("record provenance sourceId does not match ingestion source");
        if (input.provenance?.sourceType !== source.sourceType) throw new TypeError("record provenance sourceType does not match registered source");
        if (input.register !== source.register) throw new TypeError("record register does not match registered source");
        if (input.provenance?.licence !== source.licence) throw new TypeError("record provenance licence does not match registered source");
        if (source.languages && !source.languages.includes(Intl.getCanonicalLocales(input.language)[0])) {
          throw new TypeError(`language ${input.language} is not registered for this source`);
        }

        const fingerprint = contentFingerprint(input);
        const existing = await this.repository.getRecord(input.recordId);
        if (existing) {
          if (existing.fingerprint !== fingerprint) throw new Error("recordId conflict: stored content differs");
          run.duplicates += 1;
        } else {
          const knowledgeRecords = await this.adaptRecord(structuredClone(input), source);
          if (!Array.isArray(knowledgeRecords) || knowledgeRecords.length === 0) {
            throw new TypeError("capability adapter must return one or more shared knowledge records");
          }
          // Store only after all mapped records have been accepted by E004 classification.
          const added = [];
          try {
            for (const knowledgeRecord of knowledgeRecords) {
              added.push(this.classificationStore.addRecord(knowledgeRecord));
            }
            await this.repository.saveRecord({
              recordId: input.recordId, fingerprint, sourceId, language: input.language,
              acceptedAt: new Date().toISOString(), knowledgeIds: added.map(item => item.id),
              knowledgeRecords: structuredClone(added)
            });
            run.accepted += 1;
          } catch (error) {
            // Classification store currently has no transaction/rollback contract.
            // Mark this item rejected; the adapter must use deterministic IDs so a
            // retry can detect any partial classification insertion.
            throw new Error(`shared classification rejected record: ${error.message}`);
          }
        }
      } catch (error) {
        run.rejected += 1;
        await this.repository.quarantine({
          runId, sourceId, index, recordId: input?.recordId ?? null,
          reason: error.message, record: isObject(input) ? structuredClone(input) : input,
          quarantinedAt: new Date().toISOString()
        });
      }
      run.cursor = index + 1;
      run.updatedAt = new Date().toISOString();
      await this.repository.saveRun(run);
    }

    run.status = run.cursor >= records.length ? "completed" : "paused";
    run.updatedAt = new Date().toISOString();
    await this.repository.saveRun(run);
    return structuredClone(run);
  }
}
