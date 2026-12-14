import test from "node:test";
import assert from "node:assert/strict";
import { IntegratedLearner, runValidationEpisode } from "../src/validation.mjs";

test("learner starts with only the two baseline hypotheses", () => {
  const learner = new IntegratedLearner();
  assert.equal(learner.active.size, 2);
  assert.equal(learner.expanded, false);
});

test("persistent prediction error expands the hypothesis set", () => {
  const learner = new IntegratedLearner();
  learner.observe(2, 4);
  learner.observe(-2, 4);
  assert.equal(learner.expanded, true);
  assert.equal(learner.active.size, 8);
});

test("integrated learner identifies held-out hidden configurations", () => {
  const result = runValidationEpisode({ seed: 35003 });
  assert.equal(result.stationaryCheckpoint.agent, result.initialModel);
  assert.equal(result.observations, 100);
});

test("integrated learner adapts after an unannounced environment shift", () => {
  const result = runValidationEpisode({ seed: 35001, shift: true });
  assert.equal(result.shiftCheckpoint.agent, result.targetModel);
  assert.notEqual(result.shiftCheckpoint.noForgetting, result.targetModel);
});

test("episodes are deterministic and hidden labels are not part of learner state", () => {
  assert.deepEqual(runValidationEpisode({ seed: 35017 }), runValidationEpisode({ seed: 35017 }));
  const learner = new IntegratedLearner();
  assert.equal(Object.hasOwn(learner, "hiddenModel"), false);
  assert.equal(Object.hasOwn(learner, "shift"), false);
});

test("invalid settings and observations are rejected", () => {
  assert.throws(() => new IntegratedLearner({ decay: 1 }), /decay/);
  assert.throws(() => new IntegratedLearner({ expandThreshold: 0 }), /expandThreshold/);
  const learner = new IntegratedLearner();
  assert.throws(() => learner.observe(0, 1), /observation/);
  assert.throws(() => learner.observe(1, Number.NaN), /observation/);
  assert.throws(() => runValidationEpisode({ seed: 2.5 }), /seed/);
});
