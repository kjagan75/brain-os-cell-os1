import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { runBookingWorkflowDemo } from "./booking-workflow.mjs";

function testApprovalAdapters(decision = "approve", validAttestation = true) {
  return {
    approvalProvider: async ({ plan, binding }) => {
      const reviewedAt = new Date().toISOString();
      return {
        review: {
          decision,
          reviewerId: "booking-demo-reviewer",
          reviewerIssuer: "brain-os-test-fixture",
          reviewedAt,
          expiresAt: new Date(Date.parse(reviewedAt) + 5 * 60_000).toISOString(),
          binding,
          approvedStepIds: plan.actions.map(step => step.stepId),
          allowedActionIds: [...new Set(plan.actions.map(step => step.actionId))].sort()
        },
        reviewerAttestation: { token: validAttestation ? "test-only-attestation" : "forged" }
      };
    },
    verifyReviewerAttestation: (attestation, context) => {
      if (attestation?.token !== "test-only-attestation") throw new Error("test host rejected reviewer attestation");
      return {
        principalId: context.reviewerId,
        issuer: context.reviewerIssuer,
        authMethod: "test-fixture",
        authenticatedAt: context.reviewedAt,
        assertionId: "test-attestation:" + context.approvalId
      };
    }
  };
}

test("integrates goal, cognition, persistent memory, bounded actions and evidence-gated evaluation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-v01-demo-"));
  const databasePath = join(directory, "brain.sqlite");
  const reportPath = join(directory, "run-report.json");
  try {
    const result = await runBookingWorkflowDemo({ databasePath, reportPath, bookingId: "B-1001", ...testApprovalAdapters() });
    assert.equal(result.cognitive.stages.retrievalCompleted, true);
    assert.equal(result.planning.strategy, "deterministic_explicit_capability_coverage");
    assert.equal(result.planning.derivedFromCognitiveOutput, true);
    assert.equal(result.planning.modelUsed, false);
    assert.deepEqual(result.planning.requiredEvidenceRecordIds, ["booking-policy:persist-before-confirm"]);
    assert.deepEqual(result.planning.selectedCapabilityIds, ["booking.persist", "booking.emit_confirmation"]);
    assert.equal(result.uncertainty.unknownCriteria, 0);
    assert.equal(result.uncertainty.unresolvedCriteria, 0);
    assert.ok(result.elapsedMs >= 0);
    assert.ok(result.resourceUsage.start.rssBytes > 0);
    assert.ok(Number.isFinite(result.resourceUsage.deltaBytes.heapUsedBytes));
    assert.deepEqual(result.execution.results.map(item => item.status), ["completed", "completed"]);
    assert.deepEqual(result.verification.checks, { bookingPersisted: true, confirmationEmitted: true });
    assert.equal(result.evaluation.completion.status, "completed");
    assert.equal(result.evaluation.completion.verified, true);
    assert.equal(result.authorization.state, "completed");
    assert.equal(result.authorization.replanningAuthorized, false);
    assert.equal(typeof result.authorization.approvalId, "string");
    const report = JSON.parse(await readFile(reportPath, "utf8"));
    assert.equal(report.bookingId, "B-1001");
    assert.equal(report.evaluation.completion.status, "completed");
    assert.equal(report.planning.derivedFromCognitiveOutput, true);
    assert.equal(report.uncertainty.unresolvedCriteria, 0);
    assert.equal(report.resourceUsage.measurement.startsWith("process.memoryUsage snapshots"), true);
    assert.ok(JSON.parse(await readFile(reportPath + ".verification.json", "utf8")).checks.bookingPersisted);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("restarts from the same SQLite database and remains idempotent", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-v01-restart-"));
  const databasePath = join(directory, "brain.sqlite");
  const reportPath = join(directory, "run-report.json");
  try {
    const first = await runBookingWorkflowDemo({ databasePath, reportPath, bookingId: "B-2002", ...testApprovalAdapters() });
    let store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
    const firstCount = store.count;
    assert.ok(store.get("booking:B-2002"));
    assert.ok(store.get("booking-confirmation:B-2002"));
    await store.close();

    const second = await runBookingWorkflowDemo({ databasePath, reportPath, bookingId: "B-2002", ...testApprovalAdapters() });
    store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
    assert.equal(store.count, firstCount);
    assert.equal(second.evaluation.completion.status, "completed");
    assert.equal(first.evaluation.completion.status, second.evaluation.completion.status);
    await store.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});


test("fails closed when no host approval provider is supplied", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-v02-9-1-no-approval-"));
  const databasePath = join(directory, "brain.sqlite");
  try {
    await assert.rejects(
      runBookingWorkflowDemo({ databasePath, bookingId: "B-NO-APPROVAL" }),
      /host approvalProvider is required/
    );
    const store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
    assert.equal(store.get("booking:B-NO-APPROVAL"), null);
    assert.equal(store.get("booking-confirmation:B-NO-APPROVAL"), null);
    await store.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejected human review and forged reviewer attestation cannot create a booking", async () => {
  for (const [label, adapters, expected] of [
    ["rejected", testApprovalAdapters("reject"), /not explicitly approved/],
    ["forged", testApprovalAdapters("approve", false), /test host rejected reviewer attestation/]
  ]) {
    const directory = await mkdtemp(join(tmpdir(), "brain-os-v02-9-1-" + label + "-"));
    const databasePath = join(directory, "brain.sqlite");
    try {
      await assert.rejects(
        runBookingWorkflowDemo({ databasePath, bookingId: "B-" + label.toUpperCase(), ...adapters }),
        expected
      );
      const store = await new SqliteKnowledgeStore({ filePath: databasePath }).open();
      assert.equal(store.get("booking:B-" + label.toUpperCase()), null);
      assert.equal(store.get("booking-confirmation:B-" + label.toUpperCase()), null);
      await store.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
});
