import {
  normalizeKnowledgeRecord,
  normalizeKnowledgeRelation
} from "../../e0042b/src/knowledge-classification.mjs";

const TOKEN_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;
const STOP_WORDS = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "by", "from", "is", "are", "was", "were", "be", "this", "that", "as", "at", "into"]);
const MAX_RECORDS = 2000;
const VALID_RELATION_STATUSES = new Set(["proposed", "validated"]);

function tokens(value) {
  return [...new Set((String(value).normalize("NFKC").toLocaleLowerCase().match(TOKEN_PATTERN) ?? []).filter(token => !STOP_WORDS.has(token)))];
}

function parseTime(value, label) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)) ||
      !/^\d{4}-\d{2}-\d{2}T/.test(value)) {
    throw new TypeError(label + " must be an ISO-8601 timestamp");
  }
  return Date.parse(value);
}

function jaccard(left, right) {
  const a = new Set(left);
  const b = new Set(right);
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

function validateInputs({ records, relations, asOf, staleAfterDays, duplicateThreshold }) {
  if (!Array.isArray(records) || records.length > MAX_RECORDS) {
    throw new RangeError("records must be an array containing at most " + MAX_RECORDS + " records");
  }
  if (!Array.isArray(relations)) throw new TypeError("relations must be an array");
  const now = parseTime(asOf, "asOf");
  if (!Number.isInteger(staleAfterDays) || staleAfterDays < 1 || staleAfterDays > 36500) {
    throw new RangeError("staleAfterDays must be an integer from 1 to 36500");
  }
  if (typeof duplicateThreshold !== "number" || !Number.isFinite(duplicateThreshold) ||
      duplicateThreshold < 0.5 || duplicateThreshold > 1) {
    throw new RangeError("duplicateThreshold must be between 0.5 and 1");
  }
  const normalized = records.map(normalizeKnowledgeRecord);
  const ids = new Set(normalized.map(record => record.id));
  if (ids.size !== normalized.length) throw new Error("duplicate knowledge record IDs are not allowed");
  const normalizedRelations = relations.map(normalizeKnowledgeRelation);
  for (const relation of normalizedRelations) {
    if (!ids.has(relation.from) || !ids.has(relation.to)) {
      throw new Error("memory relation endpoint is missing from the consolidation snapshot");
    }
  }
  return { normalized, normalizedRelations, now };
}

function buildDuplicateCandidates(records, threshold) {
  const candidates = [];
  const indexed = records.map(record => ({ record, tokens: tokens(record.content) }));
  for (let i = 0; i < indexed.length; i += 1) {
    for (let j = i + 1; j < indexed.length; j += 1) {
      const left = indexed[i], right = indexed[j];
      if (left.record.kind !== right.record.kind) continue;
      const similarity = jaccard(left.tokens, right.tokens);
      if (similarity >= threshold) {
        candidates.push({
          recordIds: [left.record.id, right.record.id].sort(),
          kind: left.record.kind,
          similarity: Number(similarity.toFixed(4)),
          reviewRequired: true
        });
      }
    }
  }
  return candidates.sort((a, b) =>
    b.similarity - a.similarity || a.recordIds.join("|").localeCompare(b.recordIds.join("|"))
  );
}

function buildRecurringPatterns(records) {
  const groups = new Map();
  for (const record of records) {
    if (!["event", "observation"].includes(record.kind) || !record.tags.length) continue;
    const signature = record.tags.join("|");
    if (!groups.has(signature)) groups.set(signature, []);
    groups.get(signature).push(record);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([tagSignature, group]) => ({
      tagSignature: tagSignature.split("|"),
      recordIds: group.map(record => record.id).sort(),
      occurrences: group.length,
      suggestedRelation: "associated_with",
      reviewRequired: true
    }))
    .sort((a, b) => b.occurrences - a.occurrences || a.tagSignature.join("|").localeCompare(b.tagSignature.join("|")));
}

function buildConflicts(relations) {
  return relations
    .filter(relation => relation.type === "contradicts" && VALID_RELATION_STATUSES.has(relation.status))
    .map(relation => ({
      relationId: relation.id,
      from: relation.from,
      to: relation.to,
      status: relation.status,
      confidence: relation.confidence,
      evidenceRefs: [...relation.evidenceRefs],
      reviewRequired: true
    }))
    .sort((a, b) => a.relationId.localeCompare(b.relationId));
}

function buildStaleCandidates(records, now, staleAfterDays) {
  const cutoff = staleAfterDays * 86400000;
  return records.flatMap(record => {
    const recordedAt = parseTime(record.provenance.recordedAt, "record provenance.recordedAt");
    const ageDays = Math.floor((now - recordedAt) / 86400000);
    if (ageDays < staleAfterDays) return [];
    return [{
      recordId: record.id,
      status: record.status,
      recordedAt: new Date(recordedAt).toISOString(),
      ageDays,
      action: "review_freshness",
      reviewRequired: true
    }];
  }).sort((a, b) => b.ageDays - a.ageDays || a.recordId.localeCompare(b.recordId));
}

/**
 * Read-only deterministic memory health report. It proposes candidates only:
 * it never merges records, changes epistemic status or writes relationships.
 */
export function analyzeMemoryConsolidation({
  records,
  relations = [],
  asOf,
  staleAfterDays = 180,
  duplicateThreshold = 0.8
} = {}) {
  const { normalized, normalizedRelations, now } = validateInputs({
    records, relations, asOf, staleAfterDays, duplicateThreshold
  });
  const duplicates = buildDuplicateCandidates(normalized, duplicateThreshold);
  const recurringPatterns = buildRecurringPatterns(normalized);
  const conflicts = buildConflicts(normalizedRelations);
  const staleCandidates = buildStaleCandidates(normalized, now, staleAfterDays);
  return Object.freeze({
    schemaVersion: 1,
    mode: "read_only_review_candidates",
    asOf: new Date(now).toISOString(),
    scannedRecords: normalized.length,
    duplicateCandidates: Object.freeze(duplicates),
    recurringPatterns: Object.freeze(recurringPatterns),
    conflicts: Object.freeze(conflicts),
    staleCandidates: Object.freeze(staleCandidates),
    writesPerformed: 0,
    automaticMerges: 0,
    automaticStatusChanges: 0
  });
}

/**
 * Attach the read-only analyser to the shared E004.1P SQLite store.
 * A snapshot is taken per invocation; the store revision is reported so
 * callers can identify which durable snapshot was inspected.
 */
export function createMemoryConsolidationAnalyzer({ store, maxRecords = MAX_RECORDS } = {}) {
  if (!store || typeof store.list !== "function" || typeof store.listRelations !== "function") {
    throw new TypeError("an open shared SQLite knowledge store with list and listRelations is required");
  }
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > MAX_RECORDS) {
    throw new RangeError("maxRecords must be an integer from 1 to " + MAX_RECORDS);
  }
  return async function analyze(options = {}) {
    const rows = store.list({ limit: maxRecords });
    const records = rows.map(row => ({
      id: row.id,
      content: row.content,
      kind: row.metadata?.kind,
      status: row.metadata?.status,
      confidence: row.metadata?.confidence,
      tags: row.metadata?.tags ?? [],
      provenance: row.metadata?.provenance,
      evidenceRefs: row.metadata?.evidenceRefs ?? []
    }));
    const report = analyzeMemoryConsolidation({
      records,
      relations: store.listRelations(),
      ...options
    });
    return Object.freeze({ ...report, storeRevision: store.revision });
  };
}

/**
 * Deterministic, explainable relevance ranking for a goal query.
 * Refuted/superseded memories remain visible but receive no status bonus;
 * callers must not interpret a high lexical score as evidence validity.
 */
export function rankRelevantMemory(records, query, {
  asOf,
  limit = 20
} = {}) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  if (typeof query !== "string" || !tokens(query).length) throw new TypeError("query must contain searchable text");
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError("limit must be from 1 to 100");
  const now = parseTime(asOf, "asOf");
  const queryTokens = tokens(query);
  return records.map(input => {
    const record = normalizeKnowledgeRecord(input);
    const content = new Set(tokens(record.content));
    const tags = new Set(record.tags.flatMap(tokens));
    const matchedContentTokens = queryTokens.filter(token => content.has(token));
    const matchedTagTokens = queryTokens.filter(token => tags.has(token));
    const lexicalScore = matchedContentTokens.length + matchedTagTokens.length * 0.5;
    const statusBonus = record.status === "validated" ? 0.5 :
      ["observed", "inferred", "hypothesis"].includes(record.status) ? 0.25 : 0;
    const ageDays = Math.max(0, Math.floor((now - Date.parse(record.provenance.recordedAt)) / 86400000));
    const recencyBonus = 0.1 * Math.exp(-ageDays / 180);
    return {
      record,
      score: Number((lexicalScore + statusBonus + record.confidence * 0.1 + recencyBonus).toFixed(6)),
      components: {
        lexicalScore,
        statusBonus,
        confidenceContribution: Number((record.confidence * 0.1).toFixed(6)),
        recencyBonus: Number(recencyBonus.toFixed(6)),
        ageDays,
        matchedContentTokens,
        matchedTagTokens
      }
    };
  }).filter(item => item.components.lexicalScore > 0)
    .sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id))
    .slice(0, limit);
}
