import test from "node:test";
import assert from "node:assert/strict";
import { NonlinearLearner } from "../src/learner.mjs";
import { ACTIONS, features, makeWorld } from "../src/world.mjs";
import { runBenchmark } from "../src/benchmark.mjs";

test("polynomial dictionary includes nonlinear interaction terms", () => {
  const phi = features([2, 3], -1);
  assert.equal(phi.length, 10);
  assert.equal(phi[4], 4);
  assert.equal(phi[6], 6);
  assert.equal(phi[7], -2);
});

test("world exposes only observed transition interface to learner", () => {
  const world = makeWorld(7);
  const state = world.initialState();
  const next = world.transition(state, 1);
  const learner = new NonlinearLearner();
  assert.equal(learner.observe(state, 1, next), undefined);
  assert.equal(learner.observations, 1);
  assert.throws(() => learner.observe({ state }, 1, next), TypeError);
});

test("information-gain policy covers every intervention before exploiting", () => {
  const learner = new NonlinearLearner();
  for (let i = 0; i < 24; i++) {
    const state = [i / 24, 0.2];
    const action = learner.selectAction(state);
    learner.observe(state, action, [0.1, 0.2]);
  }
  for (const action of ACTIONS) assert.ok(learner.actionCounts[action] >= 8);
});

test("posterior uncertainty decreases after observations", () => {
  const learner = new NonlinearLearner();
  const before = learner.covariance[0][0];
  learner.observe([0.3, -0.2], 1, [0.4, -0.1]);
  assert.ok(learner.covariance[0][0] < before);
});

test("benchmark returns all predeclared measures for each seed", () => {
  const result = runBenchmark(2, 100);
  assert.equal(result.perSeed.length, 2);
  assert.ok(Number.isFinite(result.summary.mechanismF1));
  assert.ok("nonlinearBeatsLinearBy20Percent" in result.acceptance);
  assert.ok("warmStartBeatsColdStart" in result.acceptance);
});
