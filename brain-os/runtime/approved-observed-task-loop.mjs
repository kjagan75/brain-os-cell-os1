import { runCognitiveEngine } from "./cognitive-engine.mjs";
import { createExecutionApprovalBinding, reviewPlanExecution } from "./execution-authorization.mjs";
import { executeDurablyApprovedPlan, SqliteExecutionApprovalLedger } from "./sqlite-execution-approval-ledger.mjs";
import { derivePlanId, reconcilePlanObservations } from "./observation-reconciler.mjs";

const OBSERVATION_STATUSES = new Set(["completed", "failed", "timed_out", "blocked", "unknown"]);

function nonEmpty(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}

function utc(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) ||
      !Number.isFinite(Date.parse(value))) {
    throw new TypeError(label + " must be a valid UTC ISO-8601 timestamp ending in Z");
  }
  return new Date(value).toISOString();
}

function uniqueStrings(value, label) {
  if (!Array.isArray(value) || value.some(item => typeof item !== "string" || !item.trim()) ||
      new Set(value).size !== value.length) {
    throw new TypeError(label + " must be a unique string array");
  }
  return [...value];
}

function safeClone(value, label) {
  let encoded;
  try { encoded = JSON.stringify(value); }
  catch { throw new TypeError(label + " must be JSON serializable"); }
  if (encoded === undefined) throw new TypeError(label + " must be JSON serializable");
  return JSON.parse(encoded);
}

/**
 * Execute one explicitly reviewed task and independently reconcile its observed outcome.
 *
 * Trust boundaries are injected by the host:
 * - the reviewer-attestation verifier configured on the durable approval ledger;
 * - observeStep, which must inspect resulting state independently of the action adapter;
 * - assessCriterion, which proposes criterion outcomes and links observations/evidence;
 * - traceStore, which durably appends the complete trace.
 *
 * This is a process-local bounded capability runner, not an OS/container sandbox.
 */
export async function runApprovedObservedTask({
  goal,
  constraints = [],
  successCriteria,
  taskId,
  createdAt,
  retrieveKnowledge,
  capabilities,
  registry,
  review,
  reviewerAttestation,
  ledger,
  executionId,
  attemptId,
  observerId,
  observeStep,
  verifyEvidenceRecord,
  assessCriterion,
  traceStore,
  freshnessPolicy,
  clock = () => new Date().toISOString(),
  maxResults = 20,
  maxActions = 20,
  timeoutMs = 5_000
} = {}) {
  if (!(ledger instanceof SqliteExecutionApprovalLedger)) {
    throw new TypeError("an open SqliteExecutionApprovalLedger is required");
  }
  if (typeof observeStep !== "function") throw new TypeError("an independent observeStep adapter is required");
  if (typeof verifyEvidenceRecord !== "function") throw new TypeError("an independent verifyEvidenceRecord adapter is required");
  if (typeof assessCriterion !== "function") throw new TypeError("an assessCriterion adapter is required");
  if (!traceStore || typeof traceStore.append !== "function") {
    throw new TypeError("a durable task trace store is required");
  }
  if (typeof clock !== "function") throw new TypeError("clock must be a host-supplied function");
  executionId = nonEmpty(executionId, "executionId");
  attemptId = nonEmpty(attemptId, "attemptId");
  observerId = nonEmpty(observerId, "observerId");
  if (!freshnessPolicy || !Number.isInteger(freshnessPolicy.maxAgeMs) ||
      freshnessPolicy.maxAgeMs < 0 || !Number.isInteger(freshnessPolicy.allowedFutureSkewMs) ||
      freshnessPolicy.allowedFutureSkewMs < 0) {
    throw new TypeError("freshnessPolicy requires non-negative integer maxAgeMs and allowedFutureSkewMs");
  }

  const cognitive = await runCognitiveEngine({
    goal, constraints, successCriteria, taskId, createdAt,
    retrieveKnowledge, capabilities, registry, maxResults
  });
  const { task, planning } = cognitive;
  const plan = planning.plan;
  const planId = derivePlanId(plan);
  const binding = createExecutionApprovalBinding({ task, plan });

  const reviewed = reviewPlanExecution({ task, plan, review });
  if (reviewed.status !== "approved_for_execution") {
    return Object.freeze({
      status: "approval_not_granted",
      task,
      plan,
      planId,
      approval: reviewed,
      execution: null,
      observations: Object.freeze([]),
      reconciliation: null,
      taskCompletion: Object.freeze({
        status: "not_verified", verified: false,
        reason: "The exact current task and plan do not have an accepted explicit human approval."
      }),
      tracePersistence: Object.freeze({ persisted: false, reason: "Execution did not start." })
    });
  }

  const approvedAt = utc(clock(), "clock()");
  const ledgerRecord = ledger.create({
    approvalRecord: reviewed.approvalRecord,
    reviewerAttestation,
    createdAt: approvedAt
  });
  const execution = await executeDurablyApprovedPlan({
    ledger,
    approvalId: ledgerRecord.approvalId,
    executionId,
    task,
    plan,
    registry,
    policy: { maxActions, timeoutMs },
    now: approvedAt
  });

  const observations = [];
  const evidenceRecords = [];
  const executionResults = new Map(execution.execution.results.map(item => [item.stepId, item]));
  for (const step of plan.actions) {
    const executionResult = executionResults.get(step.stepId);
    if (!executionResult) continue;

    const observedAt = utc(clock(), "clock()");
    let observed;
    try {
      const candidate = await observeStep({
        task: safeClone(task, "task"),
        plan: safeClone(plan, "plan"),
        step: safeClone(step, "step"),
        executionResult: safeClone(executionResult, "executionResult"),
        executionId,
        attemptId,
        observedAt
      });
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate) ||
          !OBSERVATION_STATUSES.has(candidate.status) ||
          !candidate.provenance || typeof candidate.provenance.sourceRef !== "string" ||
          !candidate.provenance.sourceRef.trim() || !Array.isArray(candidate.evidenceRecords)) {
        throw new Error("observer returned a malformed observation");
      }
      const normalizedEvidence = [];
      for (const record of candidate.evidenceRecords) {
        if (!record || typeof record !== "object" || Array.isArray(record)) {
          throw new TypeError("observer evidence record must be an object");
        }
        const evidenceRecordId = nonEmpty(record.evidenceRecordId, "evidenceRecordId");
        const verified = await verifyEvidenceRecord(safeClone(record, "untrusted observer evidence"), {
          task: safeClone(task, "task"),
          plan: safeClone(plan, "plan"),
          planId,
          step: safeClone(step, "step"),
          executionId,
          attemptId,
          observedAt
        });
        if (!verified || typeof verified !== "object" || Array.isArray(verified) ||
            verified.verified !== true || verified.evidenceRecordId !== evidenceRecordId ||
            verified.taskId !== task.id || verified.planId !== planId ||
            verified.status !== "validated" ||
            !verified.provenance || typeof verified.provenance.sourceRef !== "string" ||
            !verified.provenance.sourceRef.trim() || typeof verified.capturedAt !== "string") {
          throw new Error("independent evidence verifier did not validate the scoped evidence record");
        }
        normalizedEvidence.push({
          ...safeClone(verified, "verified evidence record"),
          evidenceRecordId,
          capturedAt: utc(verified.capturedAt, "verifiedEvidence.capturedAt")
        });
      }
      observed = { ...candidate, evidenceRecords: normalizedEvidence };
    } catch (error) {
      observed = {
        status: "unknown",
        provenance: { sourceRef: "observer-error:" + attemptId + ":" + step.stepId },
        evidenceRecords: [],
        rationale: String(error?.message ?? "observation failed").slice(0, 300)
      };
    }

    const stepEvidenceIds = [];
    const candidateEvidenceIds = observed.evidenceRecords.map(item => item.evidenceRecordId);
    if (new Set(candidateEvidenceIds).size !== candidateEvidenceIds.length ||
        candidateEvidenceIds.some(id => evidenceRecords.some(item => item.evidenceRecordId === id))) {
      observed = {
        ...observed,
        status: "unknown",
        evidenceRecords: [],
        rationale: "Duplicate evidenceRecordId returned by independent observers."
      };
    }
    if (observed.status !== "unknown") {
      for (const record of observed.evidenceRecords) {
        const evidenceRecordId = record.evidenceRecordId.trim();
        evidenceRecords.push({
          ...record,
          evidenceRecordId,
          taskId: task.id,
          planId,
          capturedAt: utc(record.capturedAt, "verifiedEvidence.capturedAt")
        });
        stepEvidenceIds.push(evidenceRecordId);
      }
    }

    observations.push({
      schemaVersion: 1,
      observationId: attemptId + ":" + step.stepId,
      taskId: task.id,
      planId,
      stepId: step.stepId,
      actionId: step.actionId,
      attemptId,
      observedAt,
      observer: observerId,
      status: observed.status,
      evidenceRecordIds: stepEvidenceIds,
      provenance: safeClone(observed.provenance, "observation provenance"),
      ...(typeof observed.rationale === "string" ? { rationale: observed.rationale.slice(0, 500) } : {})
    });
  }

  const criterionAssessments = [];
  for (let index = 0; index < task.successCriteria.length; index += 1) {
    const criterion = task.successCriteria[index];
    const criterionId = task.id + ":criterion:" + (index + 1);
    let proposed;
    try {
      proposed = await assessCriterion({
        task: safeClone(task, "task"),
        plan: safeClone(plan, "plan"),
        criterion,
        criterionId,
        observations: safeClone(observations, "observations"),
        evidenceRecords: safeClone(evidenceRecords, "evidence records")
      });
      if (!proposed || typeof proposed !== "object" || Array.isArray(proposed) ||
          !["satisfied", "not_satisfied", "unknown"].includes(proposed.status) ||
          !proposed.assessor || typeof proposed.assessor.identity !== "string" ||
          !proposed.assessor.identity.trim() || typeof proposed.assessor.method !== "string" ||
          !proposed.assessor.method.trim()) {
        throw new Error("assessCriterion returned a malformed assessment");
      }
      proposed = {
        ...proposed,
        observationIds: uniqueStrings(proposed.observationIds, "assessment.observationIds"),
        evidenceRecordIds: uniqueStrings(proposed.evidenceRecordIds, "assessment.evidenceRecordIds")
      };
    } catch (error) {
      proposed = {
        status: "unknown",
        observationIds: [],
        evidenceRecordIds: [],
        assessor: { identity: "host-assessor-error", method: "exception" },
        rationale: String(error?.message ?? "criterion assessment failed").slice(0, 300)
      };
    }
    criterionAssessments.push({
      schemaVersion: 1,
      assessmentId: executionId + ":assessment:" + (index + 1),
      taskId: task.id,
      planId,
      criterionId,
      status: proposed.status,
      observationIds: proposed.observationIds,
      evidenceRecordIds: proposed.evidenceRecordIds,
      assessor: safeClone(proposed.assessor, "assessor"),
      assessedAt: utc(clock(), "clock()"),
      ...(typeof proposed.rationale === "string" ? { rationale: proposed.rationale.slice(0, 500) } : {})
    });
  }

  const evaluationTime = utc(clock(), "clock()");
  const reconciliation = reconcilePlanObservations({
    task, plan, observations, criterionAssessments, evidenceRecords,
    evaluationTime, freshnessPolicy
  });
  const trace = {
    schemaVersion: 1,
    executionId,
    attemptId,
    task,
    plan,
    planId,
    approval: reviewed.approvalRecord,
    approvalLedgerRecord: ledger.get(ledgerRecord.approvalId),
    execution,
    observations,
    evidenceRecords,
    criterionAssessments,
    reconciliation,
    recordedAt: evaluationTime
  };

  let tracePersistence;
  try {
    const persisted = await traceStore.append(trace);
    tracePersistence = Object.freeze({ persisted: true, executionId, record: persisted });
  } catch (error) {
    tracePersistence = Object.freeze({
      persisted: false,
      executionId,
      reason: String(error?.message ?? "trace persistence failed").slice(0, 500)
    });
  }

  const verified = execution.status === "execution_completed" &&
    reconciliation.completion.verified === true && tracePersistence.persisted;
  const completionStatus = verified ? "verified" :
    execution.status !== "execution_completed" ? "incomplete" :
    !reconciliation.completion.verified ? reconciliation.completion.status :
    "trace_not_persisted";
  return Object.freeze({
    status: verified ? "task_completed_and_trace_persisted" : "task_not_verified",
    task,
    plan,
    planId,
    approval: reviewed,
    execution,
    observations: Object.freeze(observations),
    evidenceRecords: Object.freeze(evidenceRecords),
    criterionAssessments: Object.freeze(criterionAssessments),
    reconciliation,
    taskCompletion: Object.freeze({
      status: completionStatus,
      verified,
      reason: verified
        ? "The approved action completed, independent observations and linked fresh evidence satisfied every criterion, and the complete trace was persisted."
        : "The task is not reported as complete unless execution, independent evidence reconciliation and durable trace persistence all succeed."
    }),
    tracePersistence
  });
}
