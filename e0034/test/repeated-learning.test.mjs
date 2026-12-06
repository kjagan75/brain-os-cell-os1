import test from "node:test";
import assert from "node:assert/strict";
import { RepeatedLearningAgent, runRepeatedEpisode } from "../src/repeated-learning.mjs";

test("agent retains evidence and improves its preferred hypothesis", () => {
  const agent = new RepeatedLearningAgent();
  for (let i = 0; i < 80; i++) {
    const x = [-2, -1, 1, 2][i % 4];
    agent.observe(x, x * x);
  }
  assert.equal(agent.preferredHypothesis().id, "quadratic");
  assert.equal(agent.observations, 80);
});

test("noisy repeated observations improve identification over one observation", () => {
  const result = runRepeatedEpisode({ seed: 34001, noiseStd: 2.5 });
  assert.notEqual(result.checkpointSelections["1"], result.initialHypothesis);
  assert.equal(result.checkpointSelections["20"], result.initialHypothesis);
});

test("agent revises its preferred hypothesis after a sustained shift", () => {
  const result = runRepeatedEpisode({ seed: 34001, noiseStd: 2.5, shift: true });
  assert.equal(result.checkpointSelections["120"], result.finalHypothesis);
  assert.notEqual(result.noForgettingCheckpoints["120"], result.finalHypothesis);
  assert.equal(result.finalPreferredHypothesis, result.finalHypothesis);
});

test("stationary and shifted episodes are reproducible", () => {
  assert.deepEqual(runRepeatedEpisode({ seed: 34017 }), runRepeatedEpisode({ seed: 34017 }));
  assert.deepEqual(
    runRepeatedEpisode({ seed: 34017, shift: true }),
    runRepeatedEpisode({ seed: 34017, shift: true })
  );
});

test("the learner is not given the hidden model or shift flag", () => {
  const agent = new RepeatedLearningAgent();
  assert.equal(Object.hasOwn(agent, "hiddenHypothesis"), false);
  assert.equal(Object.hasOwn(agent, "shift"), false);
});

test("invalid configuration and observations are rejected", () => {
  assert.throws(() => new RepeatedLearningAgent({ decay: 1 }), /decay/);
  const agent = new RepeatedLearningAgent();
  assert.throws(() => agent.observe(0, 1), /observation/);
  assert.throws(() => agent.observe(1, Number.NaN), /observation/);
  assert.throws(() => runRepeatedEpisode({ seed: 1.5 }), /seed/);
});
