import { validateGoalTask } from "./goal-task.mjs";
import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";

const MAX_RESULTS = 50;
const VALID_STATUSES = new Set(["observed", "inferred", "hypothesis", "validated", "refuted", "superseded"]);

function validateTask(task) {
  const normalized = validateGoalTask(task);
  if (normalized.status !== "ready" || normalized.successCriteria.length === 0) {
    throw new Error("task must have explicit success criteria before cognitive processing");
  }
  return normalized;
}

function rankKnowledge(records) {
  const rank = record => record.status === "validated" ? 2 :
    ["observed", "inferred", "hypothesis"].includes(record.status) ? 1 : 0;
  return records.slice().sort((a, b) =>
    rank(b) - rank(a) || b.confidence - a.confidence || a.id.localeCompare(b.id)
  );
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

/**
 * Run an inspectable cognitive cycle. Retrieval is injected; no LLM or hidden
 * knowledge source is used. Associated records are context, not proof.
 */
export async function runCognitiveCycle({ task, retrieveKnowledge, maxResults = 20 } = {}) {
  const normalizedTask = validateTask(task);
  if (typeof retrieveKnowledge !== "function") throw new TypeError("retrieveKnowledge adapter is required");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > MAX_RESULTS) {
    throw new RangeError("maxResults must be an integer from 1 to " + MAX_RESULTS);
  }

  const query = { taskId: normalizedTask.id, goal: normalizedTask.goal, successCriteria: [...normalizedTask.successCriteria] };
  const rawRecords = await retrieveKnowledge(query);
  if (!Array.isArray(rawRecords)) throw new TypeError("retrieveKnowledge must return an array");

  const records = rawRecords.map(record => {
    if (!VALID_STATUSES.has(record?.status)) throw new Error("retrieved knowledge has an unsupported status");
    return { knowledge: normalizeKnowledgeRecord(record), retrievalTrace: retrievalTraceOf(record) };
  });
  const ranked = rankKnowledge(records.map(item => item.knowledge)).slice(0, maxResults);
  const traceById = new Map(records.map(item => [item.knowledge.id, item.retrievalTrace]));
  const validatedEvidence = ranked.filter(record => record.status === "validated");
  const provisionalKnowledge = ranked.filter(record => ["observed", "inferred", "hypothesis"].includes(record.status));
  const excludedKnowledge = ranked.filter(record => ["refuted", "superseded"].includes(record.status));
  const associations = ranked.flatMap(record => {
    const trace = traceById.get(record.id);
    return trace?.source === "associated" ? [{
      recordId: record.id,
      hop: trace.hop,
      path: trace.path
    }] : [];
  });
  const memoryKinds = Object.fromEntries([...new Set(ranked.map(record => record.kind))]
    .sort().map(kind => [kind, ranked.filter(record => record.kind === kind).length]));

  return Object.freeze({
    schemaVersion: 1,
    cycleId: "cognitive-cycle:" + normalizedTask.id,
    taskId: normalizedTask.id,
    stages: Object.freeze({
      taskValidated: true,
      retrievalCompleted: true,
      evidenceAssessed: true,
      planningReady: true
    }),
    attention: Object.freeze({
      selectedRecordIds: Object.freeze(ranked.map(record => record.id)),
      validatedEvidenceCount: validatedEvidence.length,
      provisionalKnowledgeCount: provisionalKnowledge.length,
      excludedKnowledgeCount: excludedKnowledge.length,
      associatedRecordCount: associations.length
    }),
    memory: Object.freeze({
      retrievedRecordCount: ranked.length,
      kinds: Object.freeze(memoryKinds),
      associations: Object.freeze(associations)
    }),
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
      reason: "Retrieval and evidence classification do not execute actions or verify success criteria."
    })
  });
}
