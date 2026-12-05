import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark, ACTIONS } from "../src/e0022.mjs";

test("100 cells start with one shared genome; evolution remains disabled", () => {
  const result = runExperiment({ population: 100, epochs: 15 });
  assert.equal(result.population, 100);
  assert.equal(result.genomeCount, 1);
  assert.equal(result.evolution, false);
});
test("fixed seed is reproducible", () => {
  assert.deepEqual(runExperiment({ seed: 44, epochs: 50 }), runExperiment({ seed: 44, epochs: 50 }));
});
test("market-learning responds to the dominant demand in each context", () => {
  const result = runExperiment({ seed: 20261206, epochs: 240, learning: true, communication: false });
  for (const phase of result.contextResults) {
    const target = phase.targetDemand.indexOf(Math.max(...phase.targetDemand));
    assert.ok(phase.averageAllocation[target] > 0.25,
      `context ${phase.context}: target allocation ${phase.averageAllocation[target]}`);
  }
});
test("learning and communication conditions share the same environment definition", () => {
  const [control, learning, communication] = runSuite({ seed: 9, epochs: 240 });
  assert.deepEqual(control.contextResults.map(x => x.targetDemand), learning.contextResults.map(x => x.targetDemand));
  assert.deepEqual(learning.contextResults.map(x => x.targetDemand), communication.contextResults.map(x => x.targetDemand));
  assert.equal(learning.communication, false);
  assert.equal(communication.communication, true);
});
test("allocation, energy and survival metrics stay bounded", () => {
  const result = runExperiment({ epochs: 240 });
  assert.ok(result.meanAllocationScore >= 0 && result.meanAllocationScore <= 1);
  assert.ok(result.meanAbsoluteDemandError >= 0 && result.meanAbsoluteDemandError <= 1);
  assert.ok(result.meanEnergy >= 0 && result.meanEnergy <= 1.2);
  assert.ok(result.survivalRate >= 0 && result.survivalRate <= 1);
  assert.equal(result.contextResults.length, 3);
  assert.equal(result.actionDistribution.length, ACTIONS.length);
});
test("communication plasticity changes network weights", () => {
  const result = runExperiment({ epochs: 80, learning: true, communication: true });
  assert.ok(result.meanHebbianWeightChange > 0);
});
test("evolution cannot be enabled", () => {
  assert.throws(() => runExperiment({ evolution: true }), /disabled/);
});
test("multi-seed benchmark contains all three controls", () => {
  const result = runBenchmark({ seeds: [1, 2, 3], epochs: 40 });
  assert.equal(result.conditions.length, 3);
  assert.ok(result.conditions.every(condition => condition.runs === 3));
});
