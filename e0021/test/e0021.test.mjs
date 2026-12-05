import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark } from "../src/e0021.mjs";

test("100 cells share one genome and evolution stays disabled", () => {
  const result = runExperiment({ population: 100, epochs: 12 });
  assert.equal(result.population, 100);
  assert.equal(result.genomeCount, 1);
  assert.equal(result.evolution, false);
});
test("same seed produces identical output", () => {
  assert.deepEqual(runExperiment({ seed: 77, epochs: 45 }), runExperiment({ seed: 77, epochs: 45 }));
});
test("all three comparable conditions use the same environment and seed", () => {
  const [control, learning, communication] = runSuite({ seed: 12, epochs: 30 });
  assert.equal(control.seed, learning.seed);
  assert.equal(learning.seed, communication.seed);
  assert.equal(control.contextResults.length, 3);
  assert.equal(learning.communication, false);
  assert.equal(communication.communication, true);
});
test("random tie-breaking avoids deterministic action-zero lock-in", () => {
  const result = runExperiment({ seed: 2026, epochs: 30, learning: true, communication: false });
  assert.ok(result.actionDistribution[0] < 0.6, JSON.stringify(result.actionDistribution));
});
test("metrics and context scores are bounded", () => {
  const result = runExperiment({ epochs: 240 });
  assert.ok(result.meanAllocationScore >= 0 && result.meanAllocationScore <= 1);
  assert.ok(result.survivalRate >= 0 && result.survivalRate <= 1);
  assert.ok(result.meanEnergy >= 0 && result.meanEnergy <= 1.200000001, `meanEnergy=${result.meanEnergy}`);
  assert.equal(result.contextResults.length, 3);
  for (const context of result.contextResults) assert.ok(context.meanAllocationScore >= 0 && context.meanAllocationScore <= 1);
});
test("communication plasticity changes connection weights", () => {
  const result = runExperiment({ epochs: 60, learning: true, communication: true });
  assert.ok(result.meanHebbianWeightChange > 0);
});
test("evolution cannot be enabled", () => {
  assert.throws(() => runExperiment({ evolution: true }), /disabled/);
});
test("multi-seed benchmark reports all conditions", () => {
  const result = runBenchmark({ seeds: [1, 2, 3], epochs: 30 });
  assert.equal(result.conditions.length, 3);
  assert.ok(result.conditions.every(x => x.runs === 3));
});
