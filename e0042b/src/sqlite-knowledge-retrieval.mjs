import { KnowledgeClassification, normalizeKnowledgeRecord, normalizeKnowledgeRelation } from "./knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "./associative-retrieval.mjs";

const CLASSIFICATION_KEY = "brainOsClassification";

function classificationMetadata(record) {
  const value = record.metadata?.[CLASSIFICATION_KEY];
  if (!value) return null;
  if (typeof value !== "object" || Array.isArray(value) || value.schemaVersion !== 1) {
    throw new Error("stored knowledge classification metadata has an unsupported schema");
  }
  return value;
}

/**
 * SQLite-backed E004.2B retrieval adapter.
 * The supplied store must already be open and implement the E004.1P
 * SqliteKnowledgeStore contract. Only explicitly classified records are exposed.
 */
export class SqliteKnowledgeRetrieval {
  #store;
  #classification = new KnowledgeClassification();
  #retriever;
  #loadedRevision = null;

  constructor({ store } = {}) {
    if (!store || typeof store.list !== "function" ||
        typeof store.listRelations !== "function" ||
        typeof store.add !== "function" ||
        typeof store.addRelation !== "function" ||
        !Number.isInteger(store.revision)) {
      throw new Error("store must be an open E004.1P SQLite knowledge store");
    }
    this.#store = store;
    this.refresh();
  }

  get revision() { return this.#loadedRevision; }

  refresh({ attempts = 3 } = {}) {
    if (!Number.isInteger(attempts) || attempts < 1 || attempts > 10) {
      throw new Error("attempts must be an integer from 1 to 10");
    }
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const before = this.#store.revision;
      const records = this.#store.list().flatMap(stored => {
        const metadata = classificationMetadata(stored);
        if (!metadata) return [];
        return [normalizeKnowledgeRecord({ id: stored.id, content: stored.content, ...metadata })];
      });
      const ids = new Set(records.map(record => record.id));
      const relations = this.#store.listRelations().map(stored => {
        if (!ids.has(stored.from) || !ids.has(stored.to)) {
          throw new Error("stored semantic relation references an unclassified knowledge record: " + stored.id);
        }
        return normalizeKnowledgeRelation(stored);
      });
      const after = this.#store.revision;
      if (before !== after) continue;
      this.#classification = new KnowledgeClassification({ records, relations });
      this.#retriever = new AssociativeKnowledgeRetriever({ classification: this.#classification });
      this.#loadedRevision = after;
      return { revision: after, recordCount: records.length, relationCount: relations.length };
    }
    throw new Error("knowledge store changed during retrieval snapshot; refresh again");
  }

  async addRecord(input, { metadata = {} } = {}) {
    const record = normalizeKnowledgeRecord(input);
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata) ||
        Object.hasOwn(metadata, CLASSIFICATION_KEY)) {
      throw new Error("metadata must be an object and must not set the reserved classification key");
    }
    await this.#store.add({
      id: record.id,
      content: record.content,
      metadata: {
        ...structuredClone(metadata),
        [CLASSIFICATION_KEY]: {
          schemaVersion: 1, kind: record.kind, status: record.status,
          confidence: record.confidence, tags: record.tags,
          provenance: record.provenance, evidenceRefs: record.evidenceRefs
        }
      }
    });
    this.refresh();
    return this.#classification.getRecord(record.id);
  }

  async addRelation(input) {
    const relation = normalizeKnowledgeRelation(input);
    await this.#store.addRelation(relation);
    this.refresh();
    return this.#classification.getRelation(relation.id);
  }

  getRecord(id) { return this.#classification.getRecord(id); }
  listRecords() { return this.#classification.listRecords(); }
  listRelations() { return this.#classification.listRelations(); }
  search(query, options) { return this.#retriever.search(query, options); }
}
