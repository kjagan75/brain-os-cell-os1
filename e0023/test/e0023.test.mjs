import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, demandAt, runExperiment, runSuite, runBenchmark } from "../src/e0023.mjs";

test("E002.3 starts with 100 identical genomes and no evolution", () => {
  const result = runExperiment({ population: 100, epochs: 12 });
  assert.equal(result.genomeCount, 1);
  assert.equal(result.population, 100);
  assert.equal(result.evolution, false);
});
test("local sensing covers only a subset per cell while the population covers all actions", () => {
  const result = runExperiment({ epochs: 30, sensorsPerCell: 2 });
  assert.equal(result.meanSensorCount, 2);
  assert.equal(result.sensorCoverage.length, ACTIONS.length);
  assert.ok(result.sensorCoverage.every(x => x.cells > 0));
});
test("each cell retains bounded private episodic memory", () => {
  const result = runExperiment({ epochs: 80, memoryCapacity: 12 });
  assert.equal(result.meanMemoryEntries, 12);
});
test("fixed seeds are reproducible", () => {
  assert.deepEqual(runExperiment({ seed: 31, epochs: 45 }), runExperiment({ seed: 31, epochs: 45 }));
});
test("the environment changes through three demand phases", () => {
  assert.equal(demandAt(0).phase, 0);
  assert.equal(demandAt(100).phase, 1);
  assert.equal(demandAt(200).phase, 2);
});
test("all comparison conditions use identical demand targets", () => {
  const [control, local, social] = runSuite({ seed: 7, epochs: 240 });
  assert.deepEqual(control.phaseResults.map(x => x.targetDemand), local.phaseResults.map(x => x.targetDemand));
  assert.deepEqual(local.phaseResults.map(x => x.targetDemand), social.phaseResults.map(x => x.targetDemand));
  assert.equal(local.communication, false);
  assert.equal(social.communication, true);
});
test("metrics remain finite and within valid bounds", () => {
  const result = runExperiment({ epochs: 240 });
  for (const key of ["meanAllocationScore", "meanAbsoluteDemandError", "meanEnergy", "survivalRate", "meanConnectionTrust"]) {
    assert.ok(Number.isFinite(result[key]), key);
  }
  assert.ok(result.meanAllocationScore >= 0 && result.meanAllocationScore <= 1);
  assert.ok(result.survivalRate >= 0 && result.survivalRate <= 1);
});
test("communication adapts trust values without exceeding bounds", () => {
  const result = runExperiment({ epochs: 100, communication: true });
  assert.ok(result.meanConnectionTrust >= 0.05 && result.meanConnectionTrust <= 0.95);
});
test("genetic evolution cannot be enabled", () => {
  assert.throws(() => runExperiment({ evolution: true }), /disabled/);
});
test("multi-seed benchmark compares all three conditions", () => {
  const result = runBenchmark({ seeds: [1, 2, 3], epochs: 35 });
  assert.equal(result.conditions.length, 3);
  assert.ok(result.conditions.every(x => x.runs === 3));
});
