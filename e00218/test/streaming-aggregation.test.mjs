import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment } from "../src/e00218.mjs";

test("streaming aggregation preserves complete decision totals without retaining observation history", () => {
  const config = { population: 16, epochs: 180, phaseLength: 60, seed: 18029, mcSamples: 8, futureHorizon: 8, policy: "selective_risk_aware" };
  const result = runExperiment(config);
  assert.equal(result.aggregationStrategy, "streaming");
  assert.equal(result.retainedObservationHistory, false);
  assert.equal(result.observations, config.population * config.epochs);
  assert.ok(Number.isFinite(result.meanReward));
  assert.ok(Number.isFinite(result.meanRegret));
  assert.ok(Number.isFinite(result.optimalActionRate));
  assert.ok(result.meanReward >= 0 && result.meanReward <= 1);
  assert.ok(result.meanRegret >= 0);
  assert.ok(result.optimalActionRate >= 0 && result.optimalActionRate <= 1);
  assert.equal(Object.hasOwn(result, "rewards"), false);
  assert.equal(Object.hasOwn(result, "regrets"), false);
  assert.equal(Object.hasOwn(result, "optimal"), false);
});
