import test from "node:test";
import assert from "node:assert/strict";
import { runGeneralReasoningDemo } from "./general-reasoning.mjs";

test("demonstrates a general reasoning task through retrieval, evidence, reasoning and planning", async () => {
  const result = await runGeneralReasoningDemo();
  assert.equal(result.engine, "brain-os-general-cognitive-engine");
  assert.equal(result.task.goal, "Explain why a bicycle slows down when the rider stops pedalling");
  assert.deepEqual(result.cognition.knowledge.validatedEvidence.map(item => item.id).sort(), [
    "air-drag", "energy-transfer", "inertia", "rolling-resistance"
  ]);
  assert.deepEqual(result.cognition.knowledge.excluded.map(item => item.id), ["immediate-stop-claim"]);
  assert.equal(result.cognition.reasoning.contradictions.length, 1);
  assert.equal(result.cognition.reasoning.contradictions[0].relationId, "inertia-contradicts-immediate-stop");
  assert.equal(result.cognition.reasoning.contradictions[0].reviewRequired, true);
  assert.deepEqual(result.cognition.reasoning.knowledgeGaps, []);
  assert.deepEqual(result.planning.plan.actions.map(item => item.actionId), [
    "reasoning.explain-inertia",
    "reasoning.identify-resistive-forces",
    "reasoning.trace-energy-transfer"
  ]);
  assert.deepEqual(result.planning.plan.actions[2].dependsOn, [result.planning.plan.actions[1].stepId]);
  assert.equal(result.planning.trace.modelUsed, false);
  assert.equal(result.execution.status, "not_started");
  assert.equal(result.completion.status, "not_evaluated");
  assert.equal(result.governance.externalSideEffects, false);
});

test("is repeatable and does not mutate the fixture across runs", async () => {
  const first = await runGeneralReasoningDemo();
  const second = await runGeneralReasoningDemo();
  assert.deepEqual(first.cognition.attention, second.cognition.attention);
  assert.deepEqual(first.cognition.reasoning, second.cognition.reasoning);
  assert.deepEqual(first.planning, second.planning);
});
