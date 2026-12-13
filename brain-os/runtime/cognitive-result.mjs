import { evaluateTaskAndPlanRecovery } from "./task-evaluator.mjs";

function validateCognitiveInput(result) {
  if (!result || typeof result !== "object" || Array.isArray(result) ||
      result.schemaVersion !== 1 ||
      result.engine !== "brain-os-general-cognitive-engine") {
    throw new Error("a version 1 general-purpose cognitive engine result is required");
  }
  if (!result.task || result.task.status !== "ready" ||
      typeof result.task.id !== "string" || !result.task.id.trim() ||
      !Array.isArray(result.task.successCriteria) || result.task.successCriteria.length === 0) {
    throw new Error("cognitive result must contain a ready task with explicit success criteria");
  }
  const plan = result.planning?.plan;
  if (!plan || plan.schemaVersion !== 1 || plan.taskId !== result.task.id ||
      !Array.isArray(plan.actions) || plan.actions.length === 0) {
    throw new Error("cognitive result must contain a non-empty plan for the same task");
  }
  if (result.stages?.executionPerformed !== false ||
      result.execution?.status !== "not_started") {
    throw new Error("V0.3.2 accepts an unexecuted cognitive plan only");
  }
  return { task: result.task, plan };
}

/**
 * Evaluate evidence readiness for a cognitive plan without confusing it with
 * execution or task completion. This contract intentionally has no execution
 * adapter: action execution and outcome verification are separate increments.
 */
export async function evaluateCognitiveResult({
  cognitiveResult,
  retrieveKnowledge,
  assessCriterion
} = {}) {
  const { task, plan } = validateCognitiveInput(cognitiveResult);
  const evidenceEvaluation = await evaluateTaskAndPlanRecovery({
    task,
    retrieveKnowledge,
    assessCriterion
  });

  const evidenceReady = evidenceEvaluation.assessments.every(item => item.status === "satisfied");
  const blocked = evidenceEvaluation.assessments.some(item => item.status === "not_satisfied");
  const readiness = blocked ? "blocked" : evidenceReady ? "ready_for_execution" : "needs_evidence";

  return Object.freeze({
    schemaVersion: 1,
    contract: "brain-os.cognitive-result.v1",
    taskId: task.id,
    plan: Object.freeze({
      status: evidenceReady ? "ready" : "held",
      actionCount: plan.actions.length,
      reason: evidenceReady ?
        "Every success criterion has validated evidence; the plan is ready for a separately governed execution decision." :
        "The plan is held until every success criterion has sufficient validated evidence."
    }),
    evidence: Object.freeze({
      status: evidenceReady ? "sufficient" : blocked ? "counter_evidence" : "insufficient",
      assessments: evidenceEvaluation.assessments,
      summary: evidenceEvaluation.summary
    }),
    execution: Object.freeze({
      status: "not_started",
      attempted: false,
      resultCount: 0
    }),
    taskCompletion: Object.freeze({
      status: "not_verified",
      verified: false,
      reason: "Evidence readiness and plan generation do not prove that planned actions were executed or that the task outcome was achieved."
    }),
    readiness,
    recovery: evidenceEvaluation.recovery,
    governance: Object.freeze({
      executionPerformed: false,
      externalSideEffects: false,
      completionClaimed: false,
      modelUsed: cognitiveResult.governance?.modelUsed === true
    })
  });
}
