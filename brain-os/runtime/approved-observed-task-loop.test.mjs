import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCognitiveEngine } from "./cognitive-engine.mjs";
import { createActionRegistry } from "./bounded-executor.mjs";
import { createExecutionApprovalBinding } from "./execution-authorization.mjs";
import { SqliteExecutionApprovalLedger } from "./sqlite-execution-approval-ledger.mjs";
import { SqliteTaskTraceStore } from "./sqlite-task-trace-store.mjs";
import { runApprovedObservedTask } from "./approved-observed-task-loop.mjs";

const fixedTime = "2026-12-10T12:01:00.000Z";
const criterion = "The local state contains the expected value";

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-v0312-"));
  const state = { value: null };
  const registry = createActionRegistry([{
    actionId: "demo.write-local-state",
    risk: "low",
    execute: async ({ input }) => {
      state.value = input.value;
      return { accepted: true };
    }
  }]);
  const capabilities = [{
    actionId: "demo.write-local-state",
    risk: "low",
    satisfiesCriteria: [criterion],
    buildInput: () => ({ value: "brain-os-local-slice" })
  }];
  const common = {
    taskId: "local-observed-task-001",
    goal: "Write a known value to local synthetic state and verify it",
    constraints: ["Synthetic in-memory state only", "No external side effects"],
    successCriteria: [criterion],
    createdAt: "2026-12-10T12:00:00.000Z",
    retrieveKnowledge: async () => [],
    capabilities,
    registry
  };
  const cognitive = await runCognitiveEngine(common);
  const binding = createExecutionApprovalBinding({ task: cognitive.task, plan: cognitive.planning.plan });
  const review = {
    decision: "approve",
    reviewerId: "test-reviewer",
    reviewerIssuer: "brain-os-test",
    reviewedAt: "2026-12-10T12:00:30.000Z",
    expiresAt: "2026-12-10T12:10:30.000Z",
    binding,
    approvedStepIds: cognitive.planning.plan.actions.map(step => step.stepId),
    allowedActionIds: [...new Set(cognitive.planning.plan.actions.map(step => step.actionId))]
  };
  const ledger = new SqliteExecutionApprovalLedger({
    filePath: join(directory, "approvals.sqlite"),
    verifyReviewerAttestation: (_attestation, context) => ({
      principalId: context.reviewerId ?? "test-reviewer",
      issuer: "brain-os-test",
      authMethod: "test-fixture",
      authenticatedAt: "2026-12-10T12:00:20.000Z",
      assertionId: "test-attestation-001"
    })
  });
  await ledger.open();
  const traceStore = await new SqliteTaskTraceStore({
    filePath: join(directory, "traces.sqlite")
  }).open();
  t.after(() => {
    ledger.close();
    traceStore.close();
    return rm(directory, { recursive: true, force: true });
  });
  return { directory, state, registry, common, review, ledger, traceStore };
}

const freshnessPolicy = { maxAgeMs: 60_000, allowedFutureSkewMs: 1_000 };
const clock = () => fixedTime;

function observer(state) {
  return async () => ({
    status: state.value === "brain-os-local-slice" ? "completed" : "failed",
    provenance: { sourceRef: "fixture:independent-state-readback" },
    evidenceRecords: state.value === "brain-os-local-slice" ? [{
      evidenceRecordId: "local-state-readback-001",
      status: "validated",
      provenance: { sourceRef: "fixture:state-value-inspection" },
      content: "The independently inspected local state equals brain-os-local-slice."
    }] : []
  });
}

function evidenceVerifier(state) {
  return async (record, context) => {
    const verified = state.value === "brain-os-local-slice" &&
      record.evidenceRecordId === "local-state-readback-001";
    return {
      verified,
      evidenceRecordId: record.evidenceRecordId,
      taskId: context.task.id,
      planId: context.planId,
      status: verified ? "validated" : "observed",
      capturedAt: context.observedAt,
      provenance: { sourceRef: "fixture:independent-evidence-verifier" }
    };
  };
}

function assessor() {
  return async ({ observations, evidenceRecords }) => ({
    status: observations.some(item => item.status === "completed") ? "satisfied" : "not_satisfied",
    observationIds: observations.map(item => item.observationId),
    evidenceRecordIds: evidenceRecords.map(item => item.evidenceRecordId),
    assessor: { identity: "test-state-assessor", method: "exact-value-readback" },
    rationale: "Compare the independently observed state with the expected literal value."
  });
}

test("runs an approved local action, independently observes it, reconciles and persists the full trace", async t => {
  const f = await fixture(t);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: f.review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "local-execution-001",
    attemptId: "local-attempt-001",
    observerId: "local-state-observer@1",
    observeStep: observer(f.state),
    verifyEvidenceRecord: evidenceVerifier(f.state),
    assessCriterion: assessor(),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });

  assert.equal(f.state.value, "brain-os-local-slice");
  assert.equal(result.execution.status, "execution_completed");
  assert.equal(result.reconciliation.completion.verified, true);
  assert.equal(result.taskCompletion.verified, true);
  assert.equal(result.tracePersistence.persisted, true);
  assert.equal(f.ledger.get(result.approval.approvalRecord.approvalId).state, "completed");
  const persisted = f.traceStore.get("local-execution-001");
  assert.equal(persisted.reconciliation.completion.verified, true);
  assert.equal(persisted.observations.length, 1);
  assert.equal(persisted.approvalLedgerRecord.state, "completed");
  assert.equal(persisted.approval.reviewerId, "test-reviewer");
  assert.equal(f.traceStore.listByTask(f.common.taskId).length, 1);
  assert.throws(() => f.traceStore.append(persisted), /UNIQUE constraint/);
  const inconsistentLedger = structuredClone(persisted);
  inconsistentLedger.executionId = "forged-ledger-outcome-001";
  inconsistentLedger.approvalLedgerRecord.executionId = "forged-ledger-outcome-001";
  inconsistentLedger.approvalLedgerRecord.state = "failed";
  assert.throws(() => f.traceStore.append(inconsistentLedger), /approval, execution and reconciliation outcomes do not match/);
  const inconsistentExecution = structuredClone(persisted);
  inconsistentExecution.executionId = "forged-execution-outcome-001";
  inconsistentExecution.approvalLedgerRecord.executionId = "forged-execution-outcome-001";
  inconsistentExecution.execution.status = "execution_stopped";
  assert.throws(() => f.traceStore.append(inconsistentExecution), /approval, execution and reconciliation outcomes do not match/);
});

test("does not execute when the approval is bound to a different plan", async t => {
  const f = await fixture(t);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: { ...f.review, binding: { ...f.review.binding, planDigest: "stale-plan-digest" } },
    reviewerAttestation: { fixture: "not-used" },
    ledger: f.ledger,
    executionId: "local-execution-stale-001",
    attemptId: "local-attempt-stale-001",
    observerId: "local-state-observer@1",
    observeStep: observer(f.state),
    verifyEvidenceRecord: evidenceVerifier(f.state),
    assessCriterion: assessor(),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });
  assert.equal(result.status, "approval_not_granted");
  assert.equal(f.state.value, null);
  assert.equal(result.execution, null);
});

test("persists an unverified outcome when independent evidence is missing", async t => {
  const f = await fixture(t);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: f.review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "local-execution-no-evidence-001",
    attemptId: "local-attempt-no-evidence-001",
    observerId: "local-state-observer@1",
    observeStep: async () => ({
      status: "completed",
      provenance: { sourceRef: "fixture:observer-without-proof" },
      evidenceRecords: []
    }),
    verifyEvidenceRecord: evidenceVerifier(f.state),
    assessCriterion: async ({ observations }) => ({
      status: "satisfied",
      observationIds: observations.map(item => item.observationId),
      evidenceRecordIds: [],
      assessor: { identity: "test-state-assessor", method: "no-evidence" }
    }),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });
  assert.equal(result.execution.status, "execution_completed");
  assert.equal(result.reconciliation.completion.verified, false);
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.tracePersistence.persisted, true);
  assert.equal(f.traceStore.get("local-execution-no-evidence-001").reconciliation.completion.status, "needs_evidence");
});

test("observer and assessor failures are retained as unknown and never become verified completion", async t => {
  const f = await fixture(t);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: f.review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "local-execution-observer-failure-001",
    attemptId: "local-attempt-observer-failure-001",
    observerId: "local-state-observer@1",
    observeStep: async () => { throw new Error("independent state readback unavailable"); },
    verifyEvidenceRecord: evidenceVerifier(f.state),
    assessCriterion: async () => ({
      status: "invalid",
      observationIds: [],
      evidenceRecordIds: [],
      assessor: { identity: "bad-assessor", method: "malformed" }
    }),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.observations[0].status, "unknown");
  assert.equal(result.criterionAssessments[0].status, "unknown");
  assert.equal(result.tracePersistence.persisted, true);
});

test("rejects observer evidence that the independent verifier cannot validate", async t => {
  const f = await fixture(t);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: f.review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "local-execution-unverified-evidence-001",
    attemptId: "local-attempt-unverified-evidence-001",
    observerId: "local-state-observer@1",
    observeStep: async () => ({
      status: "completed",
      provenance: { sourceRef: "fixture:observer-claim-only" },
      evidenceRecords: [{ evidenceRecordId: "forged-evidence-001" }]
    }),
    verifyEvidenceRecord: async (record, context) => ({
      verified: false,
      evidenceRecordId: record.evidenceRecordId,
      taskId: context.task.id,
      planId: context.planId,
      status: "observed",
      provenance: { sourceRef: "fixture:verification-rejected" }
    }),
    assessCriterion: async ({ observations }) => ({
      status: "satisfied",
      observationIds: observations.map(item => item.observationId),
      evidenceRecordIds: ["forged-evidence-001"],
      assessor: { identity: "test-state-assessor", method: "forged-claim" }
    }),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.observations[0].status, "unknown");
  assert.equal(result.evidenceRecords.length, 0);
  assert.equal(result.tracePersistence.persisted, true);
});

test("does not report verified status when the trace cannot be persisted", async t => {
  const f = await fixture(t);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: f.review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "local-execution-trace-write-failure-001",
    attemptId: "local-attempt-trace-write-failure-001",
    observerId: "local-state-observer@1",
    observeStep: observer(f.state),
    verifyEvidenceRecord: evidenceVerifier(f.state),
    assessCriterion: assessor(),
    traceStore: { append: async () => { throw new Error("synthetic disk failure"); } },
    freshnessPolicy,
    clock
  });
  assert.equal(result.reconciliation.completion.verified, true);
  assert.equal(result.tracePersistence.persisted, false);
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.taskCompletion.status, "trace_not_persisted");
});

test("does not refresh stale evidence using the runtime observation timestamp", async t => {
  const f = await fixture(t);
  const baseVerifier = evidenceVerifier(f.state);
  const result = await runApprovedObservedTask({
    ...f.common,
    review: f.review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "local-execution-stale-evidence-001",
    attemptId: "local-attempt-stale-evidence-001",
    observerId: "local-state-observer@1",
    observeStep: observer(f.state),
    verifyEvidenceRecord: async (record, context) => ({
      ...(await baseVerifier(record, context)),
      capturedAt: "2026-12-10T11:00:00.000Z"
    }),
    assessCriterion: assessor(),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });
  assert.equal(result.evidenceRecords[0].capturedAt, "2026-12-10T11:00:00.000Z");
  assert.equal(result.reconciliation.completion.verified, false);
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.tracePersistence.persisted, true);
});


test("runs a second structured-data task through the same approved, observed and persisted loop", async t => {
  const f = await fixture(t);
  const criterion = "The contact record is normalized and independently verified";
  const goal = "Normalize a contact record and verify the resulting local state";
  const taskId = "structured-data-task-002";
  const actionId = "data.normalize-contact";
  const registry = createActionRegistry([{
    actionId,
    risk: "low",
    execute: async ({ input }) => {
      f.state.value = {
        name: input.record.name.trim(),
        email: input.record.email.trim().toLowerCase()
      };
      return { accepted: true };
    }
  }]);
  const capabilities = [{
    actionId,
    risk: "low",
    satisfiesCriteria: [criterion],
    buildInput: () => ({
      record: { name: "  Ada Lovelace  ", email: " ADA@EXAMPLE.COM " }
    })
  }];
  const task = {
    ...f.common,
    taskId,
    goal,
    successCriteria: [criterion],
    capabilities,
    registry
  };
  const cognitive = await runCognitiveEngine(task);
  const binding = createExecutionApprovalBinding({
    task: cognitive.task,
    plan: cognitive.planning.plan
  });
  const review = {
    decision: "approve",
    reviewerId: "test-reviewer",
    reviewerIssuer: "brain-os-test",
    reviewedAt: "2026-12-10T12:00:30.000Z",
    expiresAt: "2026-12-10T12:10:30.000Z",
    binding,
    approvedStepIds: cognitive.planning.plan.actions.map(step => step.stepId),
    allowedActionIds: [...new Set(cognitive.planning.plan.actions.map(step => step.actionId))]
  };

  const result = await runApprovedObservedTask({
    ...task,
    review,
    reviewerAttestation: { fixture: "approved-by-test" },
    ledger: f.ledger,
    executionId: "structured-data-execution-002",
    attemptId: "structured-data-attempt-002",
    observerId: "structured-data-observer@1",
    observeStep: async () => ({
      status: "completed",
      provenance: { sourceRef: "fixture:normalized-contact-readback" },
      evidenceRecords: [{
        evidenceRecordId: "normalized-contact-evidence-002",
        content: JSON.stringify(f.state.value)
      }]
    }),
    verifyEvidenceRecord: async (record, context) => {
      const expected = { name: "Ada Lovelace", email: "ada@example.com" };
      const verified = JSON.stringify(f.state.value) === JSON.stringify(expected) &&
        record.content === JSON.stringify(expected);
      return {
        verified,
        evidenceRecordId: record.evidenceRecordId,
        taskId: context.task.id,
        planId: context.planId,
        status: verified ? "validated" : "observed",
        capturedAt: context.observedAt,
        provenance: { sourceRef: "fixture:independent-normalization-check" }
      };
    },
    assessCriterion: async ({ observations, evidenceRecords }) => ({
      status: observations.some(item => item.status === "completed") &&
        evidenceRecords.some(item => item.status === "validated")
        ? "satisfied" : "not_satisfied",
      observationIds: observations.map(item => item.observationId),
      evidenceRecordIds: evidenceRecords.map(item => item.evidenceRecordId),
      assessor: { identity: "test-contact-assessor", method: "exact-normalized-record-comparison" }
    }),
    traceStore: f.traceStore,
    freshnessPolicy,
    clock
  });

  assert.deepEqual(f.state.value, { name: "Ada Lovelace", email: "ada@example.com" });
  assert.equal(result.execution.status, "execution_completed");
  assert.equal(result.reconciliation.completion.verified, true);
  assert.equal(result.taskCompletion.verified, true);
  assert.equal(result.tracePersistence.persisted, true);
  assert.equal(f.traceStore.get("structured-data-execution-002").task.id, taskId);
});
