import { createHash } from "node:crypto";
import { validateGoalTask } from "./goal-task.mjs";

const MAX_STEPS = 20;
const MAX_OBSERVATIONS = 200;
const OBSERVATION_STATUSES = new Set(["completed", "failed", "timed_out", "blocked", "unknown"]);
const ASSESSMENT_STATUSES = new Set(["satisfied", "not_satisfied", "unknown"]);

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function utcMillis(value, label) {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) ||
      !Number.isFinite(Date.parse(value))) {
    throw new TypeError(label + " must be a valid UTC ISO-8601 timestamp ending in Z");
  }
  return Date.parse(value);
}

function canonicalJson(value, seen = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("plan contains a non-finite number");
    return JSON.stringify(value);
  }
  if (typeof value !== "object") throw new TypeError("plan contains a non-JSON value");
  if (seen.has(value)) throw new TypeError("plan contains a cyclic value");
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null) {
    throw new TypeError("plan contains a non-plain object");
  }
  seen.add(value);
  let result;
  if (Array.isArray(value)) {
    result = "[" + Array.from({ length: value.length }, (_, index) => {
      if (!(index in value)) throw new TypeError("plan contains a sparse array");
      return canonicalJson(value[index], seen);
    }).join(",") + "]";
  } else {
    const keys = Object.keys(value).sort();
    result = "{" + keys.map(key => {
      if (value[key] === undefined) throw new TypeError("plan contains undefined");
      return JSON.stringify(key) + ":" + canonicalJson(value[key], seen);
    }).join(",") + "}";
  }
  seen.delete(value);
  return result;
}

export function derivePlanId(plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan) ||
      plan.schemaVersion !== 1 || !nonEmpty(plan.taskId) || !Array.isArray(plan.actions)) {
    throw new TypeError("a version 1 plan with taskId and actions is required");
  }
  const envelope = {
    schemaVersion: plan.schemaVersion,
    taskId: plan.taskId,
    actions: plan.actions
  };
  const digest = createHash("sha256").update(canonicalJson(envelope), "utf8").digest("hex");
  return "plan-sha256-v1:" + digest;
}

function validatePlan(task, plan) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan) ||
      plan.schemaVersion !== 1 || plan.taskId !== task.id ||
      !Array.isArray(plan.actions) || plan.actions.length < 1 || plan.actions.length > MAX_STEPS) {
    throw new Error("plan must be a version 1 plan for the supplied task with 1 to 20 actions");
  }
  const criteria = new Set(task.successCriteria);
  const steps = new Map();
  const orderedIds = [];
  for (const step of plan.actions) {
    if (!step || typeof step !== "object" || Array.isArray(step) ||
        !nonEmpty(step.stepId) || !nonEmpty(step.actionId)) {
      throw new Error("each plan step requires stepId and actionId");
    }
    if (steps.has(step.stepId)) throw new Error("plan contains duplicate stepId: " + step.stepId);
    if (!Array.isArray(step.satisfiesCriteria) ||
        step.satisfiesCriteria.some(item => !criteria.has(item)) ||
        new Set(step.satisfiesCriteria).size !== step.satisfiesCriteria.length) {
      throw new Error("plan step has invalid criterion coverage: " + step.stepId);
    }
    const dependencies = step.dependsOn ?? [];
    if (!Array.isArray(dependencies) || dependencies.some(id => !nonEmpty(id)) ||
        new Set(dependencies).size !== dependencies.length || dependencies.includes(step.stepId)) {
      throw new Error("plan step has invalid dependencies: " + step.stepId);
    }
    steps.set(step.stepId, { ...step, dependsOn: [...dependencies] });
    orderedIds.push(step.stepId);
  }
  const position = new Map(orderedIds.map((id, index) => [id, index]));
  for (const step of steps.values()) {
    for (const dependency of step.dependsOn) {
      if (!steps.has(dependency)) throw new Error("plan dependency does not exist: " + dependency);
      if (position.get(dependency) >= position.get(step.stepId)) {
        throw new Error("plan dependencies must precede dependent steps: " + step.stepId);
      }
    }
  }
  for (const criterion of task.successCriteria) {
    if (![...steps.values()].some(step => step.satisfiesCriteria.includes(criterion))) {
      throw new Error("plan has no step covering criterion: " + criterion);
    }
  }
  return { steps, orderedIds, planId: derivePlanId(plan) };
}

function validateFreshness(evaluationTime, freshnessPolicy) {
  const now = utcMillis(evaluationTime, "evaluationTime");
  if (!freshnessPolicy || typeof freshnessPolicy !== "object" ||
      !Number.isInteger(freshnessPolicy.maxAgeMs) || freshnessPolicy.maxAgeMs < 0 ||
      !Number.isInteger(freshnessPolicy.allowedFutureSkewMs) || freshnessPolicy.allowedFutureSkewMs < 0) {
    throw new TypeError("freshnessPolicy requires non-negative integer maxAgeMs and allowedFutureSkewMs");
  }
  return { now, ...freshnessPolicy };
}

function freshness(timestamp, policy, label) {
  const captured = utcMillis(timestamp, label);
  if (captured > policy.now + policy.allowedFutureSkewMs) return "future";
  if (policy.now - captured > policy.maxAgeMs) return "stale";
  return "fresh";
}

function validateEvidenceLookup(evidenceRecords) {
  if (!Array.isArray(evidenceRecords)) throw new TypeError("evidenceRecords must be an array");
  const byId = new Map();
  for (const record of evidenceRecords) {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        !nonEmpty(record.evidenceRecordId)) {
      throw new TypeError("each evidence record requires evidenceRecordId");
    }
    if (byId.has(record.evidenceRecordId)) {
      throw new Error("duplicate evidenceRecordId: " + record.evidenceRecordId);
    }
    byId.set(record.evidenceRecordId, record);
  }
  return byId;
}

function uniqueStringArray(value, label) {
  if (!Array.isArray(value) || value.some(item => !nonEmpty(item)) ||
      new Set(value).size !== value.length) {
    throw new TypeError(label + " must be a unique string array");
  }
  return value;
}

/**
 * Pure, read-only reconciliation of a task plan, observations and criterion assessments.
 * No storage, clock, executor, approval service or knowledge mutation is accessed here.
 */
export function reconcilePlanObservations({
  task, plan, observations, criterionAssessments, evidenceRecords,
  evaluationTime, freshnessPolicy, attemptSelection
} = {}) {
  const normalizedTask = validateGoalTask(task);
  if (normalizedTask.status !== "ready" || normalizedTask.successCriteria.length === 0) {
    throw new Error("task must be ready with explicit success criteria");
  }
  const validatedPlan = validatePlan(normalizedTask, plan);
  if (!Array.isArray(observations) || observations.length > MAX_OBSERVATIONS) {
    throw new TypeError("observations must be an array of at most 200 records");
  }
  if (!Array.isArray(criterionAssessments)) throw new TypeError("criterionAssessments must be an array");
  const timePolicy = validateFreshness(evaluationTime, freshnessPolicy);
  const evidenceById = validateEvidenceLookup(evidenceRecords);
  const accepted = [];
  const rejected = [];
  const unresolved = [];
  const validObservations = [];
  const observationIds = new Set();

  for (const observation of observations) {
    if (!observation || typeof observation !== "object" || Array.isArray(observation) ||
        !nonEmpty(observation.observationId) || !nonEmpty(observation.taskId) ||
        !nonEmpty(observation.planId) || !nonEmpty(observation.stepId) ||
        !nonEmpty(observation.actionId) || !nonEmpty(observation.attemptId) ||
        !nonEmpty(observation.observer) || observation.schemaVersion !== 1 || !OBSERVATION_STATUSES.has(observation.status) ||
        !observation.provenance || !nonEmpty(observation.provenance.sourceRef)) {
      throw new TypeError("observation record is malformed");
    }
    if (observationIds.has(observation.observationId)) {
      rejected.push({ recordId: observation.observationId, reason: "duplicate_observation_id" });
      continue;
    }
    observationIds.add(observation.observationId);
    if (observation.taskId !== normalizedTask.id || observation.planId !== validatedPlan.planId) {
      rejected.push({ recordId: observation.observationId, reason: "task_or_plan_identity_mismatch" });
      continue;
    }
    const step = validatedPlan.steps.get(observation.stepId);
    if (!step || step.actionId !== observation.actionId) {
      rejected.push({ recordId: observation.observationId, reason: "unknown_step_or_action_mismatch" });
      continue;
    }
    const evidenceIds = uniqueStringArray(observation.evidenceRecordIds, "observation.evidenceRecordIds");
    const observedFreshness = freshness(observation.observedAt, timePolicy, "observation.observedAt");
    if (observedFreshness !== "fresh") {
      unresolved.push({ recordId: observation.observationId, reason: "observation_" + observedFreshness });
      continue;
    }
    if (observation.status === "completed" && evidenceIds.length === 0) {
      unresolved.push({ recordId: observation.observationId, reason: "completed_observation_has_no_evidence" });
      continue;
    }
    validObservations.push({ ...observation, evidenceRecordIds: evidenceIds });
  }

  const attemptIds = [...new Set(validObservations.map(item => item.attemptId))].sort();
  let selectedAttemptId = null;
  if (attemptIds.length === 1) {
    selectedAttemptId = attemptIds[0];
    if (attemptSelection && attemptSelection.attemptId !== selectedAttemptId) {
      unresolved.push({ recordId: "attempt-selection", reason: "selected_attempt_not_present" });
      selectedAttemptId = null;
    }
  } else if (attemptIds.length > 1) {
    if (!attemptSelection || !nonEmpty(attemptSelection.attemptId) ||
        !nonEmpty(attemptSelection.policyId) || !attemptIds.includes(attemptSelection.attemptId)) {
      unresolved.push({ recordId: "attempt-selection", reason: "explicit_attempt_selection_policy_required" });
    } else {
      selectedAttemptId = attemptSelection.attemptId;
    }
  } else if (attemptSelection) {
    unresolved.push({ recordId: "attempt-selection", reason: "no_observations_for_selected_attempt" });
  }

  const selectedObservations = selectedAttemptId
    ? validObservations.filter(item => item.attemptId === selectedAttemptId)
    : [];
  const byStep = new Map();
  for (const observation of selectedObservations) {
    const list = byStep.get(observation.stepId) ?? [];
    list.push(observation);
    byStep.set(observation.stepId, list);
  }

  const evidenceStatus = new Map();
  const checkEvidence = evidenceId => {
    if (evidenceStatus.has(evidenceId)) return evidenceStatus.get(evidenceId);
    const record = evidenceById.get(evidenceId);
    let status = "valid";
    if (!record) status = "missing";
    else if (record.taskId !== normalizedTask.id || record.planId !== validatedPlan.planId) status = "scope_mismatch";
    else if (record.status !== "validated" || !record.provenance || !nonEmpty(record.provenance.sourceRef)) status = "not_validated_or_no_provenance";
    else {
      try {
        const age = freshness(record.capturedAt, timePolicy, "evidence.capturedAt");
        if (age !== "fresh") status = age;
      } catch {
        status = "invalid_timestamp";
      }
    }
    evidenceStatus.set(evidenceId, status);
    return status;
  };

  const stepResults = [];
  const stepStatus = new Map();
  for (const stepId of validatedPlan.orderedIds) {
    const step = validatedPlan.steps.get(stepId);
    const records = byStep.get(stepId) ?? [];
    if (records.length === 0) {
      stepStatus.set(stepId, "unknown");
      stepResults.push({ stepId, actionId: step.actionId, status: "needs_evidence", observationIds: [], evidenceRecordIds: [] });
      unresolved.push({ recordId: stepId, reason: "missing_observation" });
      continue;
    }
    const statuses = [...new Set(records.map(item => item.status))];
    if (statuses.length !== 1) {
      stepStatus.set(stepId, "unknown");
      stepResults.push({ stepId, actionId: step.actionId, status: "conflict", observationIds: records.map(item => item.observationId), evidenceRecordIds: [] });
      unresolved.push({ recordId: stepId, reason: "conflicting_observations_within_attempt" });
      continue;
    }
    const status = statuses[0];
    const evidenceIds = [...new Set(records.flatMap(item => item.evidenceRecordIds))].sort();
    const badEvidence = evidenceIds.map(id => ({ id, status: checkEvidence(id) })).filter(item => item.status !== "valid");
    if (status === "completed" && badEvidence.length > 0) {
      stepStatus.set(stepId, "unknown");
      stepResults.push({ stepId, actionId: step.actionId, status: "needs_evidence", observationIds: records.map(item => item.observationId), evidenceRecordIds: evidenceIds });
      for (const item of badEvidence) unresolved.push({ recordId: item.id, reason: "evidence_" + item.status });
      continue;
    }
    for (const item of records) accepted.push({ recordId: item.observationId, kind: "observation" });
    stepStatus.set(stepId, status);
    stepResults.push({ stepId, actionId: step.actionId, status, observationIds: records.map(item => item.observationId), evidenceRecordIds: evidenceIds });
  }

  for (const stepId of validatedPlan.orderedIds) {
    const step = validatedPlan.steps.get(stepId);
    const failedDependency = step.dependsOn.find(id => stepStatus.get(id) !== "completed");
    if (failedDependency && stepStatus.get(stepId) === "completed") {
      stepStatus.set(stepId, "unknown");
      const result = stepResults.find(item => item.stepId === stepId);
      result.status = "blocked_by_dependency";
      unresolved.push({ recordId: stepId, reason: "dependency_not_verified:" + failedDependency });
    }
  }

  const assessmentIds = new Set();
  const assessmentsByCriterion = new Map();
  for (const assessment of criterionAssessments) {
    if (!assessment || typeof assessment !== "object" || Array.isArray(assessment) ||
        !nonEmpty(assessment.assessmentId) || !nonEmpty(assessment.criterionId) ||
        !nonEmpty(assessment.taskId) || !nonEmpty(assessment.planId) ||
        !ASSESSMENT_STATUSES.has(assessment.status) || !assessment.assessor ||
        !nonEmpty(assessment.assessor.identity) || !nonEmpty(assessment.assessor.method) || !nonEmpty(assessment.assessedAt)) {
      throw new TypeError("criterion assessment is malformed");
    }
    if (assessmentIds.has(assessment.assessmentId)) {
      rejected.push({ recordId: assessment.assessmentId, reason: "duplicate_assessment_id" });
      continue;
    }
    assessmentIds.add(assessment.assessmentId);
    const index = normalizedTask.successCriteria.findIndex((_, i) =>
      assessment.criterionId === normalizedTask.id + ":criterion:" + (i + 1));
    if (assessment.taskId !== normalizedTask.id || assessment.planId !== validatedPlan.planId || index < 0) {
      rejected.push({ recordId: assessment.assessmentId, reason: "assessment_scope_or_criterion_mismatch" });
      continue;
    }
    const list = assessmentsByCriterion.get(index) ?? [];
    list.push(assessment);
    assessmentsByCriterion.set(index, list);
  }

  const criterionResults = normalizedTask.successCriteria.map((criterion, index) => {
    const criterionId = normalizedTask.id + ":criterion:" + (index + 1);
    const items = assessmentsByCriterion.get(index) ?? [];
    if (items.length !== 1) {
      unresolved.push({ recordId: criterionId, reason: items.length === 0 ? "missing_criterion_assessment" : "conflicting_criterion_assessments" });
      return { criterionId, criterion, status: "unknown", observationIds: [], evidenceRecordIds: [] };
    }
    const assessment = items[0];
    const assessmentFreshness = freshness(assessment.assessedAt, timePolicy, "assessment.assessedAt");
    if (assessmentFreshness !== "fresh") {
      unresolved.push({ recordId: assessment.assessmentId, reason: "assessment_" + assessmentFreshness });
      return { criterionId, criterion, status: "unknown", observationIds: [], evidenceRecordIds: [] };
    }
    const observationRefs = uniqueStringArray(assessment.observationIds, "assessment.observationIds");
    const evidenceRefs = uniqueStringArray(assessment.evidenceRecordIds, "assessment.evidenceRecordIds");
    const obsById = new Map(selectedObservations.map(item => [item.observationId, item]));
    const linkedObservations = observationRefs.map(id => obsById.get(id));
    const validLinks = linkedObservations.length > 0 && linkedObservations.every(Boolean);
    const linkedEvidence = validLinks && evidenceRefs.length > 0 && evidenceRefs.every(id =>
      linkedObservations.some(item => item.evidenceRecordIds.includes(id)) && checkEvidence(id) === "valid");
    const requiredSteps = validatedPlan.orderedIds.filter(id =>
      validatedPlan.steps.get(id).satisfiesCriteria.includes(criterion));
    const requiredComplete = requiredSteps.length > 0 &&
      requiredSteps.every(id => stepStatus.get(id) === "completed") &&
      requiredSteps.every(id => {
        const result = stepResults.find(item => item.stepId === id);
        return result && result.observationIds.some(obsId => observationRefs.includes(obsId));
      });
    let status = assessment.status;
    if (!validLinks || !linkedEvidence ||
        (status === "satisfied" && (!linkedObservations.every(item => item.status === "completed") || !requiredComplete))) {
      status = "unknown";
    }
    if (status === "unknown" || status === "not_satisfied") {
      unresolved.push({ recordId: assessment.assessmentId, reason: status === "not_satisfied" ? "criterion_not_satisfied" : "criterion_evidence_or_step_link_unresolved" });
    } else {
      accepted.push({ recordId: assessment.assessmentId, kind: "criterion_assessment" });
    }
    return { criterionId, criterion, status, observationIds: observationRefs, evidenceRecordIds: evidenceRefs };
  });

  const allStepsComplete = stepResults.every(item => item.status === "completed");
  const allCriteriaSatisfied = criterionResults.every(item => item.status === "satisfied");
  const hasBlocked = stepResults.some(item => ["blocked", "blocked_by_dependency"].includes(item.status));
  const hasFailure = stepResults.some(item => ["failed", "timed_out"].includes(item.status)) ||
    criterionResults.some(item => item.status === "not_satisfied");
  const verified = Boolean(selectedAttemptId && allStepsComplete && allCriteriaSatisfied && rejected.length === 0 && unresolved.length === 0);
  const completionStatus = verified ? "verified" : hasFailure ? "incomplete" :
    hasBlocked ? "blocked" : "needs_evidence";

  return Object.freeze({
    schemaVersion: 1,
    contract: "brain-os.observation-reconciliation.v1",
    taskId: normalizedTask.id,
    planId: validatedPlan.planId,
    attempt: Object.freeze({ selectedAttemptId, availableAttemptIds: Object.freeze(attemptIds) }),
    freshnessPolicy: Object.freeze({
      evaluationTime,
      maxAgeMs: freshnessPolicy.maxAgeMs,
      allowedFutureSkewMs: freshnessPolicy.allowedFutureSkewMs
    }),
    steps: Object.freeze(stepResults.map(item => Object.freeze(item))),
    criteria: Object.freeze(criterionResults.map(item => Object.freeze(item))),
    completion: Object.freeze({ status: completionStatus, verified }),
    trace: Object.freeze({
      accepted: Object.freeze(accepted.map(item => Object.freeze(item))),
      rejected: Object.freeze(rejected.map(item => Object.freeze(item))),
      unresolved: Object.freeze(unresolved.map(item => Object.freeze(item)))
    }),
    governance: Object.freeze({
      readOnly: true,
      actionExecutionPerformed: false,
      approvalGranted: false,
      knowledgeMutated: false,
      externalSideEffects: false
    })
  });
}
