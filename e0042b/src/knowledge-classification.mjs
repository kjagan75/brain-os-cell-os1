const KNOWLEDGE_KINDS = new Set([
  "concept", "entity", "event", "observation", "rule", "hypothesis",
  "goal", "skill", "procedure", "decision", "plan", "constraint", "metric"
]);
const KNOWLEDGE_STATUSES = new Set([
  "observed", "inferred", "hypothesis", "validated", "refuted", "superseded"
]);
const SOURCE_TYPES = new Set([
  "direct_observation", "user_input", "experiment", "external_reference",
  "system_inference", "imported_knowledge"
]);
const RELATION_TYPES = new Set([
  "supports", "contradicts", "derived_from", "part_of", "instance_of",
  "causes", "precedes", "associated_with", "requires", "achieves", "translates_to"
]);
const RELATION_STATUSES = new Set(["proposed", "validated", "rejected"]);

const nonEmpty = (value, label) => {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " must be a non-empty string");
  return value.trim();
};
const confidenceValue = (value, label = "confidence") => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(label + " must be a finite number in [0, 1]");
  }
  return value;
};
function stringList(value, label) {
  if (!Array.isArray(value)) throw new Error(label + " must be an array");
  const values = value.map(item => nonEmpty(item, label));
  if (new Set(values).size !== values.length) throw new Error(label + " must not contain duplicates");
  return values.sort((a, b) => a.localeCompare(b));
}
function provenanceValue(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("provenance is required");
  if (!SOURCE_TYPES.has(value.sourceType)) throw new Error("unsupported provenance sourceType");
  const sourceRef = nonEmpty(value.sourceRef, "provenance sourceRef");
  const recordedAt = nonEmpty(value.recordedAt, "provenance recordedAt");
  if (!Number.isFinite(Date.parse(recordedAt)) || !/^\d{4}-\d{2}-\d{2}T/.test(recordedAt)) {
    throw new Error("provenance recordedAt must be an ISO-8601 timestamp");
  }
  return { sourceType: value.sourceType, sourceRef, recordedAt: new Date(recordedAt).toISOString() };
}
function evidenceList(value, label = "evidenceRefs") {
  return stringList(value ?? [], label);
}

export function normalizeKnowledgeRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error("knowledge record is required");
  const id = nonEmpty(record.id, "knowledge id");
  const content = nonEmpty(record.content, "knowledge content");
  if (!KNOWLEDGE_KINDS.has(record.kind)) throw new Error("unsupported knowledge kind");
  if (!KNOWLEDGE_STATUSES.has(record.status)) throw new Error("unsupported knowledge status");
  const confidence = confidenceValue(record.confidence);
  const provenance = provenanceValue(record.provenance);
  const evidenceRefs = evidenceList(record.evidenceRefs);
  if ((record.status === "validated" || record.status === "refuted") && evidenceRefs.length === 0) {
    throw new Error(record.status + " knowledge requires at least one evidence reference");
  }
  return {
    id, content, kind: record.kind, status: record.status, confidence,
    tags: stringList(record.tags ?? [], "tags"),
    provenance, evidenceRefs
  };
}

export function normalizeKnowledgeRelation(relation) {
  if (!relation || typeof relation !== "object" || Array.isArray(relation)) throw new Error("knowledge relation is required");
  const id = nonEmpty(relation.id, "relation id");
  const from = nonEmpty(relation.from, "relation from");
  const to = nonEmpty(relation.to, "relation to");
  if (from === to) throw new Error("self-relations are not allowed");
  if (!RELATION_TYPES.has(relation.type)) throw new Error("unsupported knowledge relation type");
  if (!RELATION_STATUSES.has(relation.status)) throw new Error("unsupported knowledge relation status");
  const confidence = confidenceValue(relation.confidence);
  const provenance = provenanceValue(relation.provenance);
  const evidenceRefs = evidenceList(relation.evidenceRefs);
  if (relation.status === "validated" && evidenceRefs.length === 0) {
    throw new Error("validated relation requires at least one evidence reference");
  }
  return { id, from, to, type: relation.type, status: relation.status, confidence, provenance, evidenceRefs };
}

const clone = value => structuredClone(value);

export class KnowledgeClassification {
  #records = new Map();
  #relations = new Map();

  constructor({ records = [], relations = [] } = {}) {
    if (!Array.isArray(records) || !Array.isArray(relations)) throw new Error("records and relations must be arrays");
    for (const record of records) this.addRecord(record);
    for (const relation of relations) this.addRelation(relation);
  }

  addRecord(input) {
    const record = normalizeKnowledgeRecord(input);
    if (this.#records.has(record.id)) throw new Error("duplicate knowledge id: " + record.id);
    this.#records.set(record.id, record);
    return clone(record);
  }

  addRelation(input) {
    const relation = normalizeKnowledgeRelation(input);
    if (this.#relations.has(relation.id)) throw new Error("duplicate relation id: " + relation.id);
    if (!this.#records.has(relation.from) || !this.#records.has(relation.to)) {
      throw new Error("knowledge relation endpoint not found");
    }
    this.#relations.set(relation.id, relation);
    return clone(relation);
  }

  reviewRelation(id, decision = {}) {
    const current = this.#relations.get(id);
    if (!current) throw new Error("knowledge relation not found: " + id);
    if (current.status !== "proposed") throw new Error("only proposed relations can be reviewed");
    if (!decision || typeof decision !== "object" || Array.isArray(decision)) {
      throw new Error("relation review decision is required");
    }
    if (!["validated", "rejected"].includes(decision.status)) {
      throw new Error("review status must be validated or rejected");
    }
    if (!["direct_observation", "user_input", "experiment", "external_reference"].includes(decision.provenance?.sourceType)) {
      throw new Error("review provenance must come from an observation, user input, experiment or external reference");
    }
    if (!Array.isArray(decision.evidenceRefs) || decision.evidenceRefs.length === 0) {
      throw new Error("relation review requires at least one evidence reference");
    }
    const reviewed = normalizeKnowledgeRelation({
      ...current,
      status: decision.status,
      confidence: decision.confidence,
      provenance: decision.provenance,
      evidenceRefs: decision.evidenceRefs
    });
    this.#relations.set(id, reviewed);
    return clone(reviewed);
  }

  getRecord(id) {
    const record = this.#records.get(id);
    return record ? clone(record) : null;
  }

  getRelation(id) {
    const relation = this.#relations.get(id);
    return relation ? clone(relation) : null;
  }

  listRecords() {
    return [...this.#records.values()].sort((a, b) => a.id.localeCompare(b.id)).map(clone);
  }

  listRelations() {
    return [...this.#relations.values()].sort((a, b) => a.id.localeCompare(b.id)).map(clone);
  }

  getRelationsFor(id) {
    if (!this.#records.has(id)) throw new Error("knowledge item not found: " + id);
    return this.listRelations().filter(relation => relation.from === id || relation.to === id);
  }

  snapshot() {
    return { schemaVersion: 1, records: this.listRecords(), relations: this.listRelations() };
  }

  get recordCount() { return this.#records.size; }
  get relationCount() { return this.#relations.size; }
}

export const KNOWLEDGE_CLASSIFICATION_SCHEMA_VERSION = 1;


/**
 * Canonical metadata envelope for persisting an E004 classification beside
 * its knowledge record in the existing shared E004.1P SQLite store.
 */
export function knowledgeClassificationMetadata(input) {
  const record = normalizeKnowledgeRecord(input);
  return { schemaVersion: 1, record };
}

/**
 * Rebuild the E004 classification projection from the shared knowledge store.
 * Generic legacy rows without a classification envelope remain in the shared
 * store but are not fabricated into E004 records. A present-but-unsupported
 * envelope, identity mismatch, or relation to a non-classified endpoint fails
 * closed so corrupted semantic data is never silently discarded.
 */
export function restoreKnowledgeClassification(knowledgeStore) {
  if (typeof knowledgeStore?.list !== "function" ||
      typeof knowledgeStore?.listRelations !== "function") {
    throw new TypeError("an open shared knowledge store is required");
  }
  const records = [];
  const classifiedIds = new Set();
  for (const row of knowledgeStore.list()) {
    const projection = row.metadata?.classification;
    if (projection === undefined || projection === null) continue;
    if (projection.schemaVersion !== 1 || !projection.record) {
      throw new Error("knowledge record has an unsupported classification projection: " + row.id);
    }
    const record = normalizeKnowledgeRecord(projection.record);
    if (record.id !== row.id || record.content !== row.content) {
      throw new Error("classification projection does not match shared knowledge record: " + row.id);
    }
    records.push(record);
    classifiedIds.add(record.id);
  }
  const relations = knowledgeStore.listRelations();
  for (const relation of relations) {
    if (!classifiedIds.has(relation.from) || !classifiedIds.has(relation.to)) {
      throw new Error("classification relation references a record without a supported classification projection: " + relation.id);
    }
  }
  return new KnowledgeClassification({ records, relations });
}
