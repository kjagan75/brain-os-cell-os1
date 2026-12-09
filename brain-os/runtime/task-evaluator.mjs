import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";

const MAX_CRITERIA = 20;
const ASSESSMENT_STATUSES = new Set(["satisfied", "not_satisfied", "unknown"]);

function validateTask(task) {
  if (!task || typeof task !== "object" || Array.isArray(task)) throw new TypeError("task is required");
  if (task.schemaVersion !== 1) throw new Error("unsupported task schemaVersion");
  if (typeof task.id !== "string" || !task.id.trim()) throw new Error("task.id is required");
  if (typeof task.goal !== "string" || !task.goal.trim()) throw new Error("task.goal is required");
  if (task.status !== "ready") throw new Error("task must be ready before evaluation");
  if (!Array.isArray(task.successCriteria) || task.successCriteria.length === 0) {
    throw new Error("task.successCriteria must be a non-empty array");
  }
  if (task.successCriteria.length > MAX_CRITERIA) throw new RangeError("task exceeds the 20-criterion evaluation limit");
  if (task.successCriteria.some(item => typeof item !== "string" || !item.trim())) {
    throw new Error("task.successCriteria must contain non-empty strings");
  }
}

function evidenceRecords(raw, criterion) {
  if (!Array.isArray(raw)) throw new TypeError("retrieveKnowledge must return an array");
  return raw.map(record => normalizeKnowledgeRecord(record));
}

/**
 * Evaluate task criteria using an injected domain assessor and evidence from shared memory.
 * Only existing validated E004 records with source evidence can support a satisfied criterion.
 * Recovery output is a proposal; this module never changes knowledge or executes actions.
 */
export async function evaluateTaskAndPlanRecovery({
  task, retrieveKnowledge, assessCriterion, execution
} = {}) {
  validateTask(task);
  if (typeof retrieveKnowledge !== "function") throw new TypeError("retrieveKnowledge adapter is required");
  if (typeof assessCriterion !== "function") throw new TypeError("assessCriterion adapter is required");
  if (execution !== undefined &&
      (!execution || typeof execution !== "object" || execution.taskId !== task.id)) {
    throw new Error("execution trace taskId must match evaluation task");
  }

  const assessments = [];
  for (let index = 0; index < task.successCriteria.length; index += 1) {
    const criterion = task.successCriteria[index];
    const raw = await retrieveKnowledge({
      taskId: task.id, goal: criterion, successCriteria: [criterion]
    });
    const records = evidenceRecords(raw, criterion);
    const byId = new Map(records.map(record => [record.id, record]));
    if (byId.size !== records.length) throw new Error("retrieval returned duplicate knowledge IDs");

    const proposed = await assessCriterion({
      task: structuredClone(task),
      criterion,
      execution: execution ? structuredClone(execution) : null,
      availableEvidence: structuredClone(records)
    });
    if (!proposed || typeof proposed !== "object" || Array.isArray(proposed) ||
        !ASSESSMENT_STATUSES.has(proposed.status)) {
      throw new Error("assessCriterion returned an invalid status");
    }
    const ids = proposed.evidenceRecordIds ?? [];
    if (!Array.isArray(ids) || ids.some(id => typeof id !== "string" || !id.trim()) ||
        new Set(ids).size !== ids.length) {
      throw new Error("evidenceRecordIds must be a unique string array");
    }
    const cited = ids.map(id => byId.get(id)).filter(Boolean);
    const missingIds = ids.filter(id => !byId.has(id));
    const nonValidated = cited.filter(record =>
      record.status !== "validated" || record.evidenceRefs.length === 0
    );
    let status = proposed.status;
    let reason = typeof proposed.reason === "string" ? proposed.reason.slice(0, 500) : null;

    if (missingIds.length || nonValidated.length) {
      status = "unknown";
      reason = "Assessor cited missing or non-validated knowledge; criterion cannot be marked satisfied.";
    } else if (status !== "unknown" && cited.length === 0) {
      status = "unknown";
      reason = "No validated evidence records were supplied for this assessment.";
    }

    assessments.push({
      criterionId: task.id + ":criterion:" + (index + 1),
      criterion,
      status,
      reason,
      evidenceRecordIds: status === "unknown" && (missingIds.length || nonValidated.length) ? [] : ids
    });
  }

  const satisfied = assessments.filter(item => item.status === "satisfied").length;
  const notSatisfied = assessments.filter(item => item.status === "not_satisfied").length;
  const unknown = assessments.filter(item => item.status === "unknown").length;
  const completionStatus = satisfied === assessments.length ? "completed" :
    notSatisfied > 0 ? "incomplete" : "needs_evidence";

  const recoveryActions = assessments.filter(item => item.status !== "satisfied").map(item => ({
    actionId: item.criterionId + ":recovery",
    criterion: item.criterion,
    action: item.status === "not_satisfied" ?
      "Revise the task plan to address the validated counter-evidence." :
      "Collect or validate additional evidence before reassessing this criterion.",
    status: "proposed"
  }));

  return Object.freeze({
    schemaVersion: 1,
    taskId: task.id,
    assessments: Object.freeze(assessments),
    summary: Object.freeze({
      totalCriteria: assessments.length, satisfied, notSatisfied, unknown
    }),
    completion: Object.freeze({
      status: completionStatus,
      verified: completionStatus === "completed",
      reason: completionStatus === "completed" ?
        "Every success criterion has validated, evidence-backed support." :
        "One or more criteria remain unsatisfied or lack acceptable evidence."
    }),
    recovery: Object.freeze({
      required: recoveryActions.length > 0,
      actions: Object.freeze(recoveryActions)
    }),
    executionTrace: execution ? Object.freeze({
      mode: execution.mode ?? "unknown",
      stopReason: execution.stopReason ?? "unknown",
      completedActions: Array.isArray(execution.results) ?
        execution.results.filter(item => item.status === "completed").length : 0
    }) : null
  });
}
