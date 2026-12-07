import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import {
  KnowledgeClassification,
  normalizeKnowledgeRecord,
  normalizeKnowledgeRelation
} from "../../e0042b/src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../../e0042b/src/associative-retrieval.mjs";

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function storedRecord(row) {
  return normalizeKnowledgeRecord({
    id: row.id,
    content: row.content,
    ...row.metadata
  });
}

/**
 * Shared BRAIN-OS runtime for durable knowledge, relationships and retrieval.
 * Domain adapters supply normalized records; the runtime owns persistence,
 * restoration, validation and associative lookup.
 */
export class BrainOsKnowledgeRuntime {
  #store;
  #classification = null;
  #retriever = null;

  constructor({ filePath, busyTimeoutMs = 5000 } = {}) {
    this.#store = new SqliteKnowledgeStore({ filePath, busyTimeoutMs });
  }

  async open() {
    await this.#store.open();
    this.#restore();
    return this;
  }

  async ingest({ records = [], relations = [] } = {}) {
    this.#assertOpen();
    if (!Array.isArray(records) || !Array.isArray(relations)) {
      throw new Error("records and relations must be arrays");
    }

    const incomingRecords = records.map(normalizeKnowledgeRecord);
    const incomingRelations = relations.map(normalizeKnowledgeRelation);
    const currentRecords = this.#classification.listRecords();
    const currentRelations = this.#classification.listRelations();
    const recordsById = new Map(currentRecords.map(record => [record.id, record]));
    const newRecords = [];

    for (const record of incomingRecords) {
      const existing = recordsById.get(record.id);
      if (existing) {
        if (!same(existing, record)) throw new Error("knowledge id conflict: " + record.id);
      } else {
        recordsById.set(record.id, record);
        newRecords.push(record);
      }
    }

    const relationsById = new Map(currentRelations.map(relation => [relation.id, relation]));
    const newRelations = [];
    for (const relation of incomingRelations) {
      const existing = relationsById.get(relation.id);
      if (existing) {
        if (!same(existing, relation)) throw new Error("relation id conflict: " + relation.id);
      } else {
        relationsById.set(relation.id, relation);
        newRelations.push(relation);
      }
    }

    // Validate the combined graph before writing any new rows.
    new KnowledgeClassification({
      records: [...recordsById.values()],
      relations: [...relationsById.values()]
    });

    if (newRecords.length) {
      await this.#store.addMany(newRecords.map(record => ({
        id: record.id,
        content: record.content,
        createdAt: record.provenance.recordedAt,
        metadata: {
          kind: record.kind,
          status: record.status,
          confidence: record.confidence,
          tags: record.tags,
          provenance: record.provenance,
          evidenceRefs: record.evidenceRefs
        }
      })));
    }
    for (const relation of newRelations) await this.#store.addRelation(relation);

    this.#restore();
    return {
      recordsInserted: newRecords.length,
      recordsAlreadyPresent: incomingRecords.length - newRecords.length,
      relationsInserted: newRelations.length,
      relationsAlreadyPresent: incomingRelations.length - newRelations.length,
      totals: {
        records: this.#classification.recordCount,
        relations: this.#classification.relationCount
      }
    };
  }

  async reviewRelation(id, decision) {
    this.#assertOpen();
    const reviewed = await this.#store.reviewRelation(id, decision);
    this.#restore();
    return reviewed;
  }

  search(query, options) {
    this.#assertOpen();
    return this.#retriever.search(query, options);
  }

  snapshot() {
    this.#assertOpen();
    return this.#classification.snapshot();
  }

  async close() {
    this.#assertOpen();
    await this.#store.close();
    this.#classification = null;
    this.#retriever = null;
  }

  #restore() {
    const records = this.#store.list().map(storedRecord);
    const relations = this.#store.listRelations();
    this.#classification = new KnowledgeClassification({ records, relations });
    this.#retriever = new AssociativeKnowledgeRetriever({ classification: this.#classification });
  }

  #assertOpen() {
    if (!this.#classification || !this.#retriever) throw new Error("BRAIN-OS knowledge runtime is not open");
  }
}
