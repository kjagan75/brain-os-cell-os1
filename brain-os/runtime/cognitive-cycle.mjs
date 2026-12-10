import { validateGoalTask } from "./goal-task.mjs";
import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";
import { rankRelevantMemory } from "./memory-consolidation.mjs";

const MAX_RESULTS = 50;
const VALID_STATUSES = new Set(["observed", "inferred", "hypothesis", "validated", "refuted", "superseded"]);
const VALID_RELATION_STATUSES = new Set(["proposed", "validated"]);

function validateTask(task) {
  const normalized = validateGoalTask(task);
  if (normalized.status !== "ready" || normalized.successCriteria.length === 0) {
    throw new Error("task must have explicit success criteria before cognitive processing");
  }
  return normalized;
}

function retrievalTraceOf(record) {
  const trace = record?.retrievalTrace;
  if (!trace || typeof trace !== "object" || Array.isArray(trace)) return null;
  if (!["direct", "associated"].includes(trace.source)) {
    throw new Error("retrieved knowledge has an unsupported retrieval trace");
  }
  if (!Array.isArray(trace.path)) throw new Error("retrieval trace path must be an array");
  return structuredClone(trace);
}

function buildReasoningTrace({ task, ranked, traceById, retrieved }) {
  const selectedMemories = ranked.map(item => {
    const trace = traceById.get(item.record.id);
    return {
      recordId: item.record.id,
      status: item.record.status,
      score: item.score,
      scoreComponents: item.components,
      retrievalSource: trace?.source ?? "adapter_unspecified",
      relationPath: trace?.path ?? []
    };
  });

  const contradictionMap = new Map();
  for (const item of selectedMemories) {
    for (const edge of item.relationPath) {
      if (edge?.type !== "contradicts" || !VALID_RELATION_STATUSES.has(edge.status)) continue;
      const key = edge.id ?? [edge.from, edge.to, edge.type].join("|");
      if (!contradictionMap.has(key)) {
        contradictionMap.set(key, {
          relationId: edge.id ?? null,
          from: edge.from,
          to: edge.to,
          status: edge.status,
          confidence: edge.confidence,
          evidenceRefs: Array.isArray(edge.evidenceRefs) ? [...edge.evidenceRefs] : [],
          reviewRequired: true
        });
      }
    }
  }

  const criterionCoverage = task.successCriteria.map(criterion => {
    const matches = rankRelevantMemory(retrieved, criterion, {
      asOf: task.createdAt,
      limit: 100
    }).filter(item => item.record.status === "validated");
    return {
      criterion,
      lexicalValidatedCandidates: matches.map(item => item.record.id),
      status: matches.length ? "candidate_found_not_verified" : "knowledge_gap",
      reason: matches.length
        ? "Lexical overlap found; this is a retrieval candidate, not proof that the criterion is satisfied."
        : "No lexically matching validated memory was retrieved; additional evidence may be needed."
    };
  });

  return Object.freeze({
    strategy: "deterministic_memory_guided_reasoning_v1",
    query: [task.goal, ...task.successCriteria].join(" "),
    selectedMemories: Object.freeze(selectedMemories),
    contradictions: Object.freeze([...contradictionMap.values()].sort((a, b) =>
      String(a.relationId).localeCompare(String(b.relationId))
    )),
    criterionCoverage: Object.freeze(criterionCoverage),
    knowledgeGaps: Object.freeze(criterionCoverage.filter(item => item.status === "knowledge_gap")),
    limitations: Object.freeze([
      "Lexical relevance is not semantic understanding.",
      "A validated memory is a candidate source, not automatic proof that a success criterion is satisfied.",
      "Contradiction relations are surfaced for review and never resolved by this reasoning pass."
    ])
  });
}

/**
 * Run an inspectable cognitive cycle. Retrieval and relevance ranking are
 * deterministic; no LLM or hidden knowledge source is used. Associated records
 * and lexical matches are context, not proof.
 */
export async function runCognitiveCycle({ task, retrieveKnowledge, maxResults = 20 } = {}) {
  const normalizedTask = validateTask(task);
  if (typeof retrieveKnowledge !== "function") throw new TypeError("retrieveKnowledge adapter is required");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > MAX_RESULTS) {
    throw new RangeError("maxResults must be an integer from 1 to " + MAX_RESULTS);
  }

  const query = {
    taskId: normalizedTask.id,
    goal: normalizedTask.goal,
    successCriteria: [...normalizedTask.successCriteria]
  };
  const rawRecords = await retrieveKnowledge(query);
  if (!Array.isArray(rawRecords)) throw new TypeError("retrieveKnowledge must return an array");

  const records = rawRecords.map(record => {
    if (!VALID_STATUSES.has(record?.status)) throw new Error("retrieved knowledge has an unsupported status");
    return {
      knowledge: normalizeKnowledgeRecord(record),
      retrievalTrace: retrievalTraceOf(record)
    };
  });
  const traceById = new Map(records.map(item => [item.knowledge.id, item.retrievalTrace]));
  const retrieved = records.map(item => item.knowledge);
  const lexicalRanked = rankRelevantMemory(retrieved,
    [normalizedTask.goal, ...normalizedTask.successCriteria].join(" "),
    { asOf: normalizedTask.createdAt, limit: 100 }
  );
  const lexicalIds = new Set(lexicalRanked.map(item => item.record.id));
  const associatedContext = retrieved
    .filter(record => !lexicalIds.has(record.id) && traceById.get(record.id)?.source === "associated")
    .map(record => ({
      record,
      score: 0,
      components: {
        lexicalScore: 0,
        statusBonus: 0,
        confidenceContribution: 0,
        recencyBonus: 0,
        ageDays: Math.max(0, Math.floor((Date.parse(normalizedTask.createdAt) - Date.parse(record.provenance.recordedAt)) / 86400000)),
        matchedContentTokens: [],
        matchedTagTokens: [],
        associationContext: true
      }
    }))
    .sort((a, b) =>
      (traceById.get(a.record.id)?.hop ?? 0) - (traceById.get(b.record.id)?.hop ?? 0) ||
      a.record.id.localeCompare(b.record.id)
    );
  const ranked = [...lexicalRanked, ...associatedContext].slice(0, maxResults);
  const selected = ranked.map(item => item.record);
  const validatedEvidence = selected.filter(record => record.status === "validated");
  const provisionalKnowledge = selected.filter(record =>
    ["observed", "inferred", "hypothesis"].includes(record.status)
  );
  const excludedKnowledge = selected.filter(record =>
    ["refuted", "superseded"].includes(record.status)
  );
  const associations = selected.flatMap(record => {
    const trace = traceById.get(record.id);
    return trace?.source === "associated" ? [{
      recordId: record.id,
      hop: trace.hop,
      path: trace.path
    }] : [];
  });
  const memoryKinds = Object.fromEntries([...new Set(selected.map(record => record.kind))]
    .sort().map(kind => [kind, selected.filter(record => record.kind === kind).length]));
  const reasoning = buildReasoningTrace({ task: normalizedTask, ranked, traceById, retrieved });

  return Object.freeze({
    schemaVersion: 1,
    cycleId: "cognitive-cycle:" + normalizedTask.id,
    taskId: normalizedTask.id,
    stages: Object.freeze({
      taskValidated: true,
      retrievalCompleted: true,
      relevanceRanked: true,
      contradictionsSurfaced: true,
      knowledgeGapsIdentified: true,
      evidenceAssessed: true,
      planningReady: true
    }),
    attention: Object.freeze({
      selectedRecordIds: Object.freeze(selected.map(record => record.id)),
      validatedEvidenceCount: validatedEvidence.length,
      provisionalKnowledgeCount: provisionalKnowledge.length,
      excludedKnowledgeCount: excludedKnowledge.length,
      associatedRecordCount: associations.length
    }),
    memory: Object.freeze({
      retrievedRecordCount: retrieved.length,
      selectedRecordCount: selected.length,
      kinds: Object.freeze(memoryKinds),
      associations: Object.freeze(associations)
    }),
    reasoning,
    knowledge: Object.freeze({
      validatedEvidence: Object.freeze(validatedEvidence),
      provisional: Object.freeze(provisionalKnowledge),
      excluded: Object.freeze(excludedKnowledge)
    }),
    openSuccessCriteria: Object.freeze([...normalizedTask.successCriteria]),
    nextActions: Object.freeze(normalizedTask.successCriteria.map((criterion, index) => ({
      actionId: normalizedTask.id + ":criterion:" + (index + 1),
      description: "Gather and assess evidence for: " + criterion,
      status: "pending"
    }))),
    completion: Object.freeze({
      status: "not_evaluated",
      reason: "Memory retrieval, reasoning and evidence classification do not execute actions or verify success criteria."
    })
  });
}
