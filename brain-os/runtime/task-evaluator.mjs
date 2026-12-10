import { validateGoalTask } from "./goal-task.mjs";
import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";

const MAX_CRITERIA = 20;
const MAX_ACTIONS = 20;
const ASSESSMENT_STATUSES = new Set(["satisfied", "not_satisfied", "unknown"]);

function validateTask(task) {
  const normalized = validateGoalTask(task);
  if (normalized.status !== "ready" || normalized.successCriteria.length === 0) {
    throw new Error("task must be ready with explicit success criteria before evaluation");
  }
  if (normalized.successCriteria.length > MAX_CRITERIA) {
    throw new RangeError("task exceeds the 20-criterion evaluation limit");
  }
  return normalized;
}

function evidenceRecords(raw) {
  if (!Array.isArray(raw)) throw new TypeError("retrieveKnowledge must return an array");
  return raw.map(record => normalizeKnowledgeRecord(record));
}

function reconcilePlanExecution(task, plan, execution) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan) ||
      plan.schemaVersion !== 1 || plan.taskId !== task.id || !Array.isArray(plan.actions)) {
    throw new Error("execution plan must be a version 1 plan for the evaluation task");
  }
  if (plan.actions.length === 0 || plan.actions.length > MAX_ACTIONS) {
    throw new RangeError("execution plan must contain 1 to 20 actions");
  }
  if (!execution || typeof execution !== "object" || execution.taskId !== task.id) {
    throw new Error("a matching execution trace is required when a plan is supplied");
  }
  const criteria = new Set(task.successCriteria);
  const steps = new Map();
  const criteriaToSteps = new Map(task.successCriteria.map(criterion => [criterion, []]));

  for (const step of plan.actions) {
    if (!step || typeof step !== "object" || Array.isArray(step) ||
        typeof step.stepId !== "string" || !step.stepId.trim() ||
        typeof step.actionId !== "string" || !step.actionId.trim()) {
      throw new Error("each planned action requires stepId and actionId");
    }
    if (steps.has(step.stepId)) throw new Error("execution plan contains duplicate stepId: " + step.stepId);
    if (!Array.isArray(step.satisfiesCriteria) ||
        step.satisfiesCriteria.some(criterion => !criteria.has(criterion))) {
      throw new Error("planned action has invalid criterion coverage: " + step.stepId);
    }
    const dependencies = step.dependsOn ?? [];
    if (!Array.isArray(dependencies) || dependencies.some(id => typeof id !== "string" || !id.trim()) ||
        new Set(dependencies).size !== dependencies.length || dependencies.includes(step.stepId)) {
      throw new Error("planned action has invalid dependencies: " + step.stepId);
    }
    steps.set(step.stepId, { ...step, dependsOn: [...dependencies] });
    for (const criterion of step.satisfiesCriteria) criteriaToSteps.get(criterion).push(step.stepId);
  }
  for (const step of steps.values()) {
    for (const dependency of step.dependsOn) {
      if (!steps.has(dependency)) throw new Error("planned dependency does not exist: " + dependency);
    }
  }

  const results = Array.isArray(execution.results) ? execution.results : [];
  const resultByStep = new Map();
  const resultIndex = new Map();
  results.forEach((result, index) => {
    if (!result || typeof result !== "object" || typeof result.stepId !== "string" ||
        typeof result.actionId !== "string" || typeof result.status !== "string") {
      throw new Error("execution result is malformed");
    }
    if (resultByStep.has(result.stepId)) throw new Error("execution trace contains duplicate step result: " + result.stepId);
    const planned = steps.get(result.stepId);
    if (!planned) throw new Error("execution trace contains an unplanned step: " + result.stepId);
    if (planned.actionId !== result.actionId) throw new Error("execution action does not match planned action: " + result.stepId);
    resultByStep.set(result.stepId, result);
    resultIndex.set(result.stepId, index);
  });

  const stepComplete = new Map();
  const dependencyIssues = [];
  for (const step of steps.values()) {
    const result = resultByStep.get(step.stepId);
    let complete = result?.status === "completed";
    for (const dependency of step.dependsOn) {
      const dependencyResult = resultByStep.get(dependency);
      const dependencyBeforeStep = resultIndex.has(dependency) && resultIndex.has(step.stepId) &&
        resultIndex.get(dependency) < resultIndex.get(step.stepId);
      if (dependencyResult?.status !== "completed" || !dependencyBeforeStep) {
        complete = false;
        dependencyIssues.push({ stepId: step.stepId, dependencyStepId: dependency });
      }
    }
    stepComplete.set(step.stepId, complete);
  }

  const unexecutedStepIds = [...steps.keys()].filter(id => !resultByStep.has(id));
  const failedStepIds = [...steps.keys()].filter(id => resultByStep.has(id) && resultByStep.get(id).status !== "completed");
  const incompleteCriteria = task.successCriteria.filter(criterion => {
    const mappedSteps = criteriaToSteps.get(criterion);
    return mappedSteps.length === 0 || mappedSteps.some(stepId => stepComplete.get(stepId) !== true);
  });
  const allStepsComplete = [...steps.keys()].every(id => stepComplete.get(id) === true);
  const complete = execution.stopReason === "completed" &&
    resultByStep.size === steps.size && allStepsComplete;
  const problemStepIds = [...new Set([
    ...unexecutedStepIds,
    ...failedStepIds,
    ...dependencyIssues.map(issue => issue.stepId)
  ])];
  const unassociatedProblemActionIds = problemStepIds
    .filter(stepId => (steps.get(stepId)?.satisfiesCriteria ?? []).length === 0)
    .map(stepId => steps.get(stepId).actionId);

  return {
    status: complete ? "complete" : "incomplete",
    complete,
    plannedActions: steps.size,
    reportedActions: resultByStep.size,
    completedActions: [...stepComplete.values()].filter(Boolean).length,
    failedActions: failedStepIds.length,
    unexecutedStepIds,
    failedStepIds,
    dependencyIssues,
    incompleteCriteria,
    unassociatedProblemActionIds
  };
}

/**
 * Evaluate task criteria using validated shared-memory evidence and, when supplied,
 * reconcile the plan against the exact execution trace. A criterion cannot be satisfied
 * if its plan is missing coverage or the execution did not complete every planned action.
 * Recovery output is advisory; this module never changes knowledge or executes actions.
 */
export async function evaluateTaskAndPlanRecovery({
  task, retrieveKnowledge, assessCriterion, execution, plan
} = {}) {
  const normalizedTask = validateTask(task);
  if (typeof retrieveKnowledge !== "function") throw new TypeError("retrieveKnowledge adapter is required");
  if (typeof assessCriterion !== "function") throw new TypeError("assessCriterion adapter is required");
  if (execution !== undefined &&
      (!execution || typeof execution !== "object" || execution.taskId !== normalizedTask.id)) {
    throw new Error("execution trace taskId must match evaluation task");
  }
  const executionAssessment = plan ? reconcilePlanExecution(normalizedTask, plan, execution) : null;

  const assessments = [];
  for (let index = 0; index < normalizedTask.successCriteria.length; index += 1) {
    const criterion = normalizedTask.successCriteria[index];
    const raw = await retrieveKnowledge({
      taskId: normalizedTask.id, goal: criterion, successCriteria: [criterion]
    });
    const records = evidenceRecords(raw);
    const byId = new Map(records.map(record => [record.id, record]));
    if (byId.size !== records.length) throw new Error("retrieval returned duplicate knowledge IDs");

    const plannedSteps = plan ? plan.actions.filter(step =>
      Array.isArray(step.satisfiesCriteria) && step.satisfiesCriteria.includes(criterion)
    ) : [];
    const proposed = await assessCriterion({
      task: structuredClone(normalizedTask),
      criterion,
      execution: execution ? structuredClone(execution) : null,
      plannedSteps: structuredClone(plannedSteps),
      executionAssessment: executionAssessment ? structuredClone(executionAssessment) : null,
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
    if (plan && (plannedSteps.length === 0 ||
        executionAssessment.incompleteCriteria.includes(criterion))) {
      status = "unknown";
      reason = "The plan/execution trace does not show this criterion's required actions completed in dependency order.";
    }

    assessments.push({
      criterionId: normalizedTask.id + ":criterion:" + (index + 1),
      criterion,
      status,
      reason,
      evidenceRecordIds: status === "unknown" && (missingIds.length || nonValidated.length) ? [] : ids,
      plannedActionIds: plannedSteps.map(step => step.actionId)
    });
  }

  const satisfied = assessments.filter(item => item.status === "satisfied").length;
  const notSatisfied = assessments.filter(item => item.status === "not_satisfied").length;
  const unknown = assessments.filter(item => item.status === "unknown").length;
  const executionIncomplete = Boolean(plan && executionAssessment && !executionAssessment.complete);
  const completionStatus = executionIncomplete ? "incomplete" :
    satisfied === assessments.length ? "completed" :
    notSatisfied > 0 ? "incomplete" : "needs_evidence";

  const recoveryActions = assessments.filter(item => item.status !== "satisfied").map(item => {
    const relatedSteps = plan ? plan.actions.filter(step =>
      Array.isArray(step.satisfiesCriteria) && step.satisfiesCriteria.includes(item.criterion)
    ) : [];
    const relatedStepIds = relatedSteps.map(step => step.stepId);
    const failedRelated = relatedStepIds.some(id => executionAssessment?.failedStepIds.includes(id));
    const dependencyRelated = relatedStepIds.some(id =>
      executionAssessment?.dependencyIssues.some(issue => issue.stepId === id)
    );
    const unexecutedRelated = relatedStepIds.some(id => executionAssessment?.unexecutedStepIds.includes(id));
    const criterionExecutionIncomplete = Boolean(plan && executionAssessment &&
      executionAssessment.incompleteCriteria.includes(item.criterion));
    const type = criterionExecutionIncomplete ? "repair_execution" :
      item.status === "not_satisfied" ? "revise_plan" : "collect_evidence";
    const cause = failedRelated ? "action_failed" :
      dependencyRelated ? "dependency_order_violation" :
      unexecutedRelated ? "action_not_run" :
      item.status === "not_satisfied" ? "validated_counter_evidence" : "insufficient_validated_evidence";
    return {
      proposalId: item.criterionId + ":recovery",
      actionId: item.criterionId + ":recovery",
      type,
      cause,
      criterionId: item.criterionId,
      criterion: item.criterion,
      affectedCriterionIds: [item.criterionId],
      relatedActionIds: item.plannedActionIds,
      action: type === "repair_execution" ?
        "Review the planned action results and dependency order; repair or obtain approval for the incomplete capability before reassessment." :
        type === "revise_plan" ?
          "Revise the task plan to address the validated counter-evidence." :
          "Collect or validate additional evidence before reassessing this criterion.",
      requiresHumanApproval: true,
      autoExecutable: false,
      status: "proposed"
    };
  });
  if (executionAssessment?.unassociatedProblemActionIds.length) {
    recoveryActions.push({
      proposalId: normalizedTask.id + ":execution:recovery",
      actionId: normalizedTask.id + ":execution:recovery",
      type: "repair_execution",
      cause: "unassociated_action_incomplete",
      criterionId: null,
      criterion: "Execution plan",
      affectedCriterionIds: [],
      relatedActionIds: executionAssessment.unassociatedProblemActionIds,
      action: "Review and repair the incomplete supporting capability before treating the overall plan as complete.",
      requiresHumanApproval: true,
      autoExecutable: false,
      status: "proposed"
    });
  }

  return Object.freeze({
    schemaVersion: 1,
    taskId: normalizedTask.id,
    assessments: Object.freeze(assessments),
    summary: Object.freeze({
      totalCriteria: assessments.length, satisfied, notSatisfied, unknown
    }),
    completion: Object.freeze({
      status: completionStatus,
      verified: completionStatus === "completed",
      reason: completionStatus === "completed" ?
        "Every success criterion has validated, evidence-backed support and all planned actions completed." :
        executionIncomplete ?
          "The overall plan did not complete every planned action, even if some criteria have supporting evidence." :
          "One or more criteria remain unsatisfied or lack acceptable evidence."
    }),
    recovery: Object.freeze({
      status: recoveryActions.length > 0 ? "proposed" : "not_required",
      required: recoveryActions.length > 0,
      requiresHumanApproval: recoveryActions.length > 0,
      autoExecutionAllowed: false,
      actions: Object.freeze(recoveryActions.map(action => Object.freeze(action)))
    }),
    executionTrace: execution ? Object.freeze({
      mode: execution.mode ?? "unknown",
      stopReason: execution.stopReason ?? "unknown",
      completedActions: Array.isArray(execution.results) ?
        execution.results.filter(item => item.status === "completed").length : 0,
      planReconciliation: executionAssessment ? Object.freeze(executionAssessment) : null
    }) : null
  });
}
