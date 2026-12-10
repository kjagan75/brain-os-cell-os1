import test from "node:test";
import assert from "node:assert/strict";
import { createGoalTask } from "./goal-task.mjs";
import { derivePlanId, reconcilePlanObservations } from "./observation-reconciler.mjs";

const task = createGoalTask({
  id: "observe-task-1",
  goal: "Complete a synthetic two-step workflow",
  constraints: ["Synthetic fixtures only"],
  successCriteria: ["First step is complete", "Second step is complete"],
  createdAt: "2026-12-10T10:00:00.000Z"
});
const plan = {
  schemaVersion: 1,
  taskId: task.id,
  actions: [
    { stepId: "step-1", actionId: "action.one", input: { value: 1 }, dependsOn: [], satisfiesCriteria: [task.successCriteria[0]], evidenceRecordIds: [], risk: "low" },
    { stepId: "step-2", actionId: "action.two", input: { value: 2 }, dependsOn: ["step-1"], satisfiesCriteria: [task.successCriteria[1]], evidenceRecordIds: [], risk: "low" }
  ]
};
const planId = derivePlanId(plan);
const evaluationTime = "2026-12-10T11:00:00.000Z";
const freshnessPolicy = { maxAgeMs: 60 * 60 * 1000, allowedFutureSkewMs: 1000 };
const evidenceRecords = [
  { evidenceRecordId: "ev-1", taskId: task.id, planId, status: "validated", provenance: { sourceRef: "fixture:one" }, capturedAt: "2026-12-10T10:59:30.000Z" },
  { evidenceRecordId: "ev-2", taskId: task.id, planId, status: "validated", provenance: { sourceRef: "fixture:two" }, capturedAt: "2026-12-10T10:59:40.000Z" }
];
const observations = [
  { schemaVersion: 1, observationId: "obs-1", taskId: task.id, planId, stepId: "step-1", actionId: "action.one", attemptId: "attempt-1", observedAt: "2026-12-10T10:59:45.000Z", observer: "fixture-adapter@1", status: "completed", evidenceRecordIds: ["ev-1"], provenance: { sourceRef: "fixture:obs-one" } },
  { schemaVersion: 1, observationId: "obs-2", taskId: task.id, planId, stepId: "step-2", actionId: "action.two", attemptId: "attempt-1", observedAt: "2026-12-10T10:59:50.000Z", observer: "fixture-adapter@1", status: "completed", evidenceRecordIds: ["ev-2"], provenance: { sourceRef: "fixture:obs-two" } }
];
const assessments = [
  { schemaVersion: 1, assessmentId: "assessment-1", taskId: task.id, planId, criterionId: task.id + ":criterion:1", status: "satisfied", observationIds: ["obs-1"], evidenceRecordIds: ["ev-1"], assessor: { identity: "fixture-assessor@1", method: "synthetic-rule" }, assessedAt: "2026-12-10T10:59:55.000Z" },
  { schemaVersion: 1, assessmentId: "assessment-2", taskId: task.id, planId, criterionId: task.id + ":criterion:2", status: "satisfied", observationIds: ["obs-2"], evidenceRecordIds: ["ev-2"], assessor: { identity: "fixture-assessor@1", method: "synthetic-rule" }, assessedAt: "2026-12-10T10:59:55.000Z" }
];
const run = (overrides = {}) => reconcilePlanObservations({
  task, plan, observations, criterionAssessments: assessments, evidenceRecords,
  evaluationTime, freshnessPolicy, ...overrides
});

test("derives a deterministic, versioned plan identity", () => {
  assert.equal(derivePlanId(plan), planId);
  assert.match(planId, /^plan-sha256-v1:[a-f0-9]{64}$/);
  assert.notEqual(derivePlanId({ ...plan, actions: [...plan.actions].reverse() }), planId);
  assert.throws(() => derivePlanId({ ...plan, actions: [{ ...plan.actions[0], input: undefined }] }), /undefined/);
});

test("verifies completion only with complete, linked, fresh observations and assessments", () => {
  const result = run();
  assert.equal(result.completion.status, "verified");
  assert.equal(result.completion.verified, true);
  assert.deepEqual(result.steps.map(item => item.status), ["completed", "completed"]);
  assert.deepEqual(result.criteria.map(item => item.status), ["satisfied", "satisfied"]);
  assert.equal(result.governance.readOnly, true);
  assert.equal(result.governance.actionExecutionPerformed, false);
  assert.equal(result.governance.knowledgeMutated, false);
});

test("missing observations and assessments fail closed", () => {
  const result = run({ observations: [observations[0]], criterionAssessments: [assessments[0]] });
  assert.equal(result.completion.verified, false);
  assert.equal(result.completion.status, "needs_evidence");
  assert.equal(result.steps[1].status, "needs_evidence");
  assert.equal(result.criteria[1].status, "unknown");
});

test("rejects observations with wrong task, plan, step or action identity", () => {
  const variants = [
    { ...observations[0], observationId: "wrong-task", taskId: "other" },
    { ...observations[0], observationId: "wrong-plan", planId: "other" },
    { ...observations[0], observationId: "wrong-step", stepId: "missing" },
    { ...observations[0], observationId: "wrong-action", actionId: "other" }
  ];
  const result = run({ observations: [...variants, observations[1]] });
  assert.equal(result.completion.verified, false);
  assert.equal(result.trace.rejected.length, 4);
});

test("duplicate observation IDs are rejected and conflicting statuses remain unresolved", () => {
  const duplicate = run({ observations: [...observations, observations[0]] });
  assert.equal(duplicate.trace.rejected.some(item => item.reason === "duplicate_observation_id"), true);
  const conflict = run({ observations: [...observations, { ...observations[0], observationId: "obs-1-conflict", status: "failed" }] });
  assert.equal(conflict.steps[0].status, "conflict");
  assert.equal(conflict.completion.verified, false);
});

test("requires explicit attempt selection when observations span multiple attempts", () => {
  const secondAttempt = observations.map(item => ({ ...item, observationId: item.observationId + "-retry", attemptId: "attempt-2" }));
  const unresolved = run({ observations: [...observations, ...secondAttempt] });
  assert.equal(unresolved.completion.verified, false);
  assert.equal(unresolved.trace.unresolved.some(item => item.reason === "explicit_attempt_selection_policy_required"), true);
  const selected = run({
    observations: [...observations, ...secondAttempt],
    criterionAssessments: assessments.map((item, index) => ({
      ...item,
      assessmentId: item.assessmentId + "-retry",
      observationIds: [secondAttempt[index].observationId]
    })),
    attemptSelection: { attemptId: "attempt-2", policyId: "operator-selected-attempt-v1" }
  });
  assert.equal(selected.completion.verified, true);
  assert.equal(selected.attempt.selectedAttemptId, "attempt-2");
});

test("rejects unvalidated, unscoped, missing and stale evidence", () => {
  const badEvidence = [
    { ...evidenceRecords[0], status: "hypothesis" },
    { ...evidenceRecords[1], taskId: "other" }
  ];
  const result = run({ evidenceRecords: badEvidence });
  assert.equal(result.completion.verified, false);
  assert.equal(result.steps[0].status, "needs_evidence");
  assert.equal(result.steps[1].status, "needs_evidence");
  const stale = run({
    evidenceRecords: evidenceRecords.map(item => ({ ...item, capturedAt: "2026-12-10T08:00:00.000Z" }))
  });
  assert.equal(stale.completion.verified, false);
  assert.equal(stale.trace.unresolved.some(item => item.reason === "evidence_stale"), true);
});

test("requires explicit freshness policy and trusted evaluation time", () => {
  assert.throws(() => run({ freshnessPolicy: undefined }), /freshnessPolicy/);
  assert.throws(() => run({ evaluationTime: "2026-12-10T11:00:00+01:00" }), /UTC/);
  const future = run({
    observations: observations.map(item => ({ ...item, observedAt: "2026-12-10T12:00:00.000Z" }))
  });
  assert.equal(future.completion.verified, false);
});

test("failed prerequisite prevents dependent step completion", () => {
  const result = run({
    observations: [
      { ...observations[0], status: "failed", evidenceRecordIds: [] },
      observations[1]
    ],
    criterionAssessments: assessments.map(item => item.criterionId.endsWith(":1")
      ? { ...item, status: "not_satisfied", evidenceRecordIds: [] } : item)
  });
  assert.equal(result.steps[0].status, "failed");
  assert.equal(result.steps[1].status, "blocked_by_dependency");
  assert.equal(result.completion.verified, false);
});

test("rejects duplicate evidence IDs and malformed plans", () => {
  assert.throws(() => run({ evidenceRecords: [evidenceRecords[0], evidenceRecords[0]] }), /duplicate evidenceRecordId/);
  assert.throws(() => run({ plan: { ...plan, actions: [plan.actions[0], { ...plan.actions[1], dependsOn: ["unknown"] }] } }), /dependency does not exist/);
});

test("criterion evidence must link to the selected attempt's completed observations", () => {
  const result = run({
    criterionAssessments: assessments.map(item => item.criterionId.endsWith(":1")
      ? { ...item, evidenceRecordIds: ["ev-2"] } : item)
  });
  assert.equal(result.criteria[0].status, "unknown");
  assert.equal(result.completion.verified, false);
});

test("validated counter-evidence is retained as incomplete rather than discarded", () => {
  const result = run({
    observations: [
      { ...observations[0], status: "failed" },
      observations[1]
    ],
    criterionAssessments: assessments.map(item => item.criterionId.endsWith(":1")
      ? { ...item, status: "not_satisfied" } : item)
  });
  assert.equal(result.criteria[0].status, "not_satisfied");
  assert.equal(result.completion.status, "incomplete");
  assert.equal(result.completion.verified, false);
});
