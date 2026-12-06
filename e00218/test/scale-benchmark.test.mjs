import test from "node:test";
import assert from "node:assert/strict";
import { SCALE_POPULATIONS, SCALE_PROFILE, validateScaleResults, summarizeScaleResults } from "../bench/scale-benchmark.mjs";

const rows = SCALE_POPULATIONS.map(population => ({
  population, epochs: SCALE_PROFILE.epochs, observations: population * SCALE_PROFILE.epochs,
  elapsedSeconds: population / 100, decisionsPerSecond: 1000,
  peakRssBytes: population * 1024, heapUsedBytes: population * 512,
  meanReward: 0.2, meanRegret: 0.1
}));

test("scale profile covers 100, 1000 and 10000 cells with a common workload", () => {
  assert.deepEqual(SCALE_POPULATIONS, [100, 1000, 10000]);
  assert.equal(SCALE_PROFILE.epochs, 180);
  assert.equal(SCALE_PROFILE.phaseLength, 60);
  assert.equal(SCALE_PROFILE.policy, "selective_risk_aware");
  assert.equal(SCALE_PROFILE.environment, "stationary");
  assert.equal(new Set(SCALE_POPULATIONS.map(n => n * SCALE_PROFILE.epochs)).size, 3);
});

test("scale evidence requires complete decision counts and finite performance metrics", () => {
  assert.equal(validateScaleResults(rows), true);
  assert.equal(summarizeScaleResults(rows)[2].populationScale, 100);
  assert.throws(() => validateScaleResults(rows.slice(0, 2)), /Expected results/);
  assert.throws(() => validateScaleResults(rows.map((x, i) => i === 1 ? {...x, observations: 1} : x)), /Decision count/);
  assert.throws(() => validateScaleResults(rows.map((x, i) => i === 2 ? {...x, elapsedSeconds: NaN} : x)), /Invalid elapsedSeconds/);
});
