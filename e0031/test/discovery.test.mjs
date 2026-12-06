import test from "node:test";
import assert from "node:assert/strict";
import { IndependentDiscoveryAgent, runDiscoveryEpisode } from "../src/discovery.mjs";

test("agent begins with explicit uncertainty and identifies an unobserved knowledge gap", () => {
  const agent = new IndependentDiscoveryAgent();
  const hypotheses = agent.formHypotheses();
  assert.equal(hypotheses.length, 5);
  assert.ok(hypotheses.every((x) => x.observations === 0 && x.uncertainty === Infinity));
  assert.deepEqual(agent.identifyKnowledgeGap(hypotheses), { type: "unobserved_action", action: 0 });
});

test("agent selects experiments, observes outcomes and updates its own beliefs", () => {
  const agent = new IndependentDiscoveryAgent();
  const event = agent.step((action) => 0.2 + action * 0.1);
  assert.equal(event.experiment, 0);
  assert.equal(event.observation, 0.2);
  assert.equal(event.updatedBelief.count, 1);
  assert.equal(agent.totalObservations, 1);
  assert.equal(agent.getKnowledge()[0].predictedMean, 0.2);
  for (const key of ["knowledgeGap", "hypotheses", "experiment", "prediction", "observation", "updatedBelief"]) {
    assert.ok(Object.hasOwn(event, key), "missing trace field " + key);
  }
});

test("agent is deterministic for the same hidden task seed", () => {
  const a = runDiscoveryEpisode({ seed: 777, trainingSteps: 120, holdoutSamples: 12 });
  const b = runDiscoveryEpisode({ seed: 777, trainingSteps: 120, holdoutSamples: 12 });
  assert.deepEqual(a, b);
});

test("hidden task does not expose its reward mapping to the learner", () => {
  const agent = new IndependentDiscoveryAgent();
  assert.equal(Object.hasOwn(agent, "trueMeans"), false);
  assert.deepEqual(Object.keys(agent), ["beliefs", "exploration", "totalObservations", "history"]);
});

test("episode records independent hypotheses and held-out evaluation", () => {
  const result = runDiscoveryEpisode({ seed: 91, trainingSteps: 100, holdoutSamples: 10 });
  assert.equal(result.observations, 100);
  assert.equal(result.trace.length, 100);
  assert.equal(result.knowledge.length, 5);
  assert.ok(result.knowledge.every((x) => x.observations > 0));
  assert.ok(Number.isFinite(result.evaluation.learnedHoldoutMse));
  assert.ok(Number.isFinite(result.evaluation.priorHoldoutMse));
  assert.ok(result.trace.every((x) => x.hypotheses.length === 5));
});

test("invalid experiment settings are rejected", () => {
  assert.throws(() => runDiscoveryEpisode({ trainingSteps: 2 }), /trainingSteps/);
  assert.throws(() => runDiscoveryEpisode({ holdoutSamples: 0 }), /holdoutSamples/);
  assert.throws(() => runDiscoveryEpisode({ noiseStd: 0 }), /noiseStd/);
});
