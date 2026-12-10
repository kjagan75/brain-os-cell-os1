import test from "node:test";
import assert from "node:assert/strict";
import { createActionRegistry } from "./bounded-executor.mjs";
import { runSafeTaskLoop } from "./safe-task-loop.mjs";

const createdAt = "2026-12-10T12:00:00.000Z";
const criterion = "Explain evaporation";
const evidence = {
  id: "evaporation-source",
  content: "Evaporation changes liquid water into water vapour.",
  kind: "observation",
  status: "validated",
  confidence: 0.99,
  tags: ["water-cycle", "evaporation"],
  provenance: {
    sourceType: "experiment",
    sourceRef: "fixture:water-cycle",
    recordedAt: createdAt
  },
  evidenceRefs: ["fixture://science/water-cycle#evaporation"]
};

function input({ knowledge = [evidence], assessment } = {}) {
  let invoked = 0;
  const capabilities = [{
    actionId: "science.explain-evaporation",
    risk: "low",
    satisfiesCriteria: [criterion],
    buildInput: ({ task }) => ({ goal: task.goal })
  }];
  const registry = createActionRegistry([{
    actionId: "science.explain-evaporation",
    risk: "low",
    execute: async () => {
      invoked += 1;
      return { unexpectedlyExecuted: true };
    }
  }]);
  return {
    args: {
      taskId: "safe-loop-001",
      goal: "Explain evaporation using retrieved knowledge",
      constraints: ["Use retrieved knowledge only"],
      successCriteria: [criterion],
      createdAt,
      retrieveKnowledge: async () => knowledge,
      assessCriterion: assessment ?? (async () => ({
        status: "satisfied",
        evidenceRecordIds: ["evaporation-source"]
      })),
      capabilities,
      registry
    },
    getInvoked: () => invoked
  };
}

test("composes cognition, evidence readiness and a dry-run preview without invoking actions", async () => {
  const fixture = input();
  const result = await runSafeTaskLoop(fixture.args);

  assert.equal(result.loop, "brain-os.safe-task-loop.v1");
  assert.equal(result.status, "dry_run_ready_for_review");
  assert.equal(result.readiness.readiness, "ready_for_execution");
  assert.equal(result.executionPreview.mode, "dry_run");
  assert.deepEqual(result.executionPreview.results.map(item => item.status), ["dry_run"]);
  assert.equal(fixture.getInvoked(), 0);
  assert.equal(result.stages.actionExecutionPerformed, false);
  assert.equal(result.taskCompletion.verified, false);
  assert.equal(result.governance.executionApprovalObtained, false);
  assert.equal(result.governance.externalSideEffects, false);
});

test("keeps the task held when criterion evidence is unknown while allowing a non-executing preview", async () => {
  const fixture = input({
    knowledge: [],
    assessment: async () => ({ status: "unknown", evidenceRecordIds: [] })
  });
  const result = await runSafeTaskLoop(fixture.args);

  assert.equal(result.status, "dry_run_held_for_evidence");
  assert.equal(result.readiness.readiness, "needs_evidence");
  assert.equal(result.readiness.plan.status, "held");
  assert.equal(result.executionPreview.mode, "dry_run");
  assert.equal(fixture.getInvoked(), 0);
  assert.equal(result.taskCompletion.status, "not_verified");
});

test("does not claim completion even when the evidence assessor says criteria are satisfied", async () => {
  const fixture = input();
  const result = await runSafeTaskLoop(fixture.args);
  assert.equal(result.readiness.readiness, "ready_for_execution");
  assert.equal(result.taskCompletion.status, "not_verified");
  assert.equal(result.stages.completionEvaluated, false);
  assert.equal(result.governance.completionClaimed, false);
});

test("fails closed when evidence assessment adapters are absent or malformed", async () => {
  const fixture = input();
  await assert.rejects(
    () => runSafeTaskLoop({ ...fixture.args, assessCriterion: undefined }),
    /assessCriterion adapter is required/
  );
  await assert.rejects(
    () => runSafeTaskLoop({
      ...fixture.args,
      assessCriterion: async () => ({ status: "made_up", evidenceRecordIds: [] })
    }),
    /invalid status/
  );
});

test("respects the bounded preview action limit", async () => {
  const fixture = input();
  await assert.rejects(
    () => runSafeTaskLoop({ ...fixture.args, maxActions: 0 }),
    /maxActions/
  );
});
