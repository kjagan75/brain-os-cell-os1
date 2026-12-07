const NODE_KINDS = new Set([
  "lexeme", "sense", "concept", "morpheme", "grammar_rule",
  "phrase", "sentence", "semantic_frame", "translation_candidate",
  "source", "evidence"
]);
const EDGE_KINDS = new Set([
  "HAS_FORM", "HAS_SENSE", "EXPRESSES_CONCEPT", "MORPHOLOGICAL_FORM_OF",
  "GOVERNED_BY", "SUBJECT_OF", "OBJECT_OF", "MODIFIES", "ALIGNS_WITH",
  "TRANSLATES_TO", "SUPPORTED_BY", "CONTRADICTS", "DERIVED_FROM",
  "PART_OF", "INSTANCE_OF", "ASSOCIATED_WITH"
]);
const NODE_STATUSES = new Set(["candidate", "reviewed", "approved", "rejected"]);
const EDGE_STATUSES = new Set(["proposed", "validated", "rejected"]);
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const confidenceValid = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const validLanguage = value => {
  if (!nonEmpty(value)) return false;
  try { return Intl.getCanonicalLocales(value).length === 1; } catch { return false; }
};

function validateProvenance(value, errors) {
  if (!isObject(value)) { errors.push("provenance must be an object"); return; }
  for (const field of ["sourceId", "sourceType", "locator", "licence", "recordedAt"]) {
    if (!nonEmpty(value[field])) errors.push(`provenance.${field} is required`);
  }
  if (nonEmpty(value.recordedAt) &&
      (!Number.isFinite(Date.parse(value.recordedAt)) || !/^\\d{4}-\\d{2}-\\d{2}T/.test(value.recordedAt))) {
    errors.push("provenance.recordedAt must be an ISO-8601 timestamp");
  }
}

function validateEvidence(value, errors) {
  if (!Array.isArray(value) || value.some(item => !nonEmpty(item))) {
    errors.push("evidenceRefs must be an array of non-empty references");
  }
}

export function validateKnowledgeGraphNode(input) {
  const errors = [];
  if (!isObject(input)) return { valid: false, errors: ["node must be an object"] };
  if (input.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!nonEmpty(input.id)) errors.push("id is required");
  if (!NODE_KINDS.has(input.kind)) errors.push("node kind is unsupported");
  if (!nonEmpty(input.content)) errors.push("content is required");
  if (!isObject(input.metadata)) errors.push("metadata must be an object");
  if (input.language !== undefined && !validLanguage(input.language)) errors.push("language must be a BCP-47 tag");
  if (input.register !== undefined && !nonEmpty(input.register)) errors.push("register must be non-empty when supplied");
  if (!NODE_STATUSES.has(input.reviewStatus)) errors.push("reviewStatus is invalid");
  if (!confidenceValid(input.confidence)) errors.push("confidence must be between 0 and 1");
  validateEvidence(input.evidenceRefs, errors);
  validateProvenance(input.provenance, errors);
  if (input.reviewStatus === "approved" && input.evidenceRefs?.length === 0) errors.push("approved node requires evidence");
  return { valid: errors.length === 0, errors };
}

export function normaliseKnowledgeGraphNode(input) {
  const result = validateKnowledgeGraphNode(input);
  if (!result.valid) throw new TypeError(`Invalid graph node: ${result.errors.join("; ")}`);
  const copy = structuredClone(input);
  if (copy.language) copy.language = Intl.getCanonicalLocales(copy.language)[0];
  return copy;
}

export function validateKnowledgeGraphEdge(input) {
  const errors = [];
  if (!isObject(input)) return { valid: false, errors: ["edge must be an object"] };
  if (input.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!nonEmpty(input.id)) errors.push("id is required");
  if (!nonEmpty(input.from) || !nonEmpty(input.to)) errors.push("from and to are required");
  if (input.from === input.to) errors.push("self-edges are not allowed");
  if (!EDGE_KINDS.has(input.type)) errors.push("edge type is unsupported");
  if (!EDGE_STATUSES.has(input.status)) errors.push("edge status is invalid");
  if (!confidenceValid(input.confidence)) errors.push("confidence must be between 0 and 1");
  if (!nonEmpty(input.context)) errors.push("context is required");
  if (input.register !== undefined && !nonEmpty(input.register)) errors.push("register must be non-empty when supplied");
  validateEvidence(input.evidenceRefs, errors);
  validateProvenance(input.provenance, errors);
  if (input.status === "validated" && input.evidenceRefs?.length === 0) errors.push("validated edge requires evidence");
  return { valid: errors.length === 0, errors };
}

export function normaliseKnowledgeGraphEdge(input) {
  const result = validateKnowledgeGraphEdge(input);
  if (!result.valid) throw new TypeError(`Invalid graph edge: ${result.errors.join("; ")}`);
  return structuredClone(input);
}

export const KNOWLEDGE_GRAPH_SCHEMA_VERSION = 1;
