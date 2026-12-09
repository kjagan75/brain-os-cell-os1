import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";

const MAX_RESULTS = 50;
const VALID_STATUSES = new Set(["observed", "inferred", "hypothesis", "validated", "refuted", "superseded"]);

function validateTask(task) {
  if (!task || typeof task !== "object" || Array.isArray(task)) throw new TypeError("task is required");
  if (task.schemaVersion !== 1) throw new Error("unsupported task schemaVersion");
  if (typeof task.id !== "string" || !task.id.trim()) throw new Error("task.id is required");
  if (typeof task.goal !== "string" || !task.goal.trim()) throw new Error("task.goal is required");
  if (task.status !== "ready") throw new Error("task must have explicit success criteria before cognitive processing");
  if (!Array.isArray(task.successCriteria) || task.successCriteria.length === 0) {
    throw new Error("task.successCriteria must be a non-empty array");
  }
  if (task.successCriteria.some(item => typeof item !== "string" || !item.trim())) {
    throw new Error("task.successCriteria must contain non-empty strings");
  }
}

function rankKnowledge(records) {
  const rank = record => record.status === "validated" ? 2 :
    ["observed", "inferred", "hypothesis"].includes(record.status) ? 1 : 0;
  return records.slice().sort((a, b) =>
    rank(b) - rank(a) || b.confidence - a.confidence || a.id.localeCompare(b.id)
  );
}

/**
 * Run a deliberately small, inspectable cognitive cycle.
 * Retrieval is an injected adapter; no language model or hidden knowledge source is used.
 * This stage assesses evidence quality and exposes open criteria; it does not claim task completion.
 */
export async function runCognitiveCycle({ task, retrieveKnowledge, maxResults = 20 } = {}) {
  validateTask(task);
  if (typeof retrieveKnowledge !== "function") throw new TypeError("retrieveKnowledge adapter is required");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > MAX_RESULTS) {
    throw new RangeError("maxResults must be an integer from 1 to " + MAX_RESULTS);
  }

  const query = { taskId: task.id, goal: task.goal, successCriteria: [...task.successCriteria] };
  const rawRecords = await retrieveKnowledge(query);
  if (!Array.isArray(rawRecords)) throw new TypeError("retrieveKnowledge must return an array");

  const records = rawRecords.map(record => {
    if (!VALID_STATUSES.has(record?.status)) throw new Error("retrieved knowledge has an unsupported status");
    return normalizeKnowledgeRecord(record);
  });
  const ranked = rankKnowledge(records).slice(0, maxResults);
  const validatedEvidence = ranked.filter(record => record.status === "validated");
  const provisionalKnowledge = ranked.filter(record => ["observed", "inferred", "hypothesis"].includes(record.status));
  const excludedKnowledge = ranked.filter(record => ["refuted", "superseded"].includes(record.status));

  return Object.freeze({
    schemaVersion: 1,
    cycleId: "cognitive-cycle:" + task.id,
    taskId: task.id,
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
      excludedKnowledgeCount: excludedKnowledge.length
    }),
    knowledge: Object.freeze({
      validatedEvidence: Object.freeze(validatedEvidence),
      provisional: Object.freeze(provisionalKnowledge),
      excluded: Object.freeze(excludedKnowledge)
    }),
    openSuccessCriteria: Object.freeze([...task.successCriteria]),
    nextActions: Object.freeze(task.successCriteria.map((criterion, index) => ({
      actionId: task.id + ":criterion:" + (index + 1),
      description: "Gather and assess evidence for: " + criterion,
      status: "pending"
    }))),
    completion: Object.freeze({
      status: "not_evaluated",
      reason: "This increment retrieves and classifies evidence; it does not execute or verify success criteria."
    })
  });
}
