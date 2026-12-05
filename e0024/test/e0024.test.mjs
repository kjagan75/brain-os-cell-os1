import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, demandAt, runExperiment, runSuite, runBenchmark } from "../src/e0024.mjs";

test("identical genomes are retained across the population", () => {
  const r = runExperiment({ population: 40, epochs: 80, seed: 1 });
  assert.equal(r.genomeCount, 1);
});
test("demand generation is deterministic for a seeded stream", () => {
  const a = demandAt(0, () => 0.25);
  const b = demandAt(0, () => 0.25);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a.demand.reduce((x, y) => x + y, 0) - 1) < 1e-10);
});
test("all four communication conditions run", () => {
  const r = runSuite({ population: 30, epochs: 80, seed: 4 });
  assert.deepEqual(r.map(x => x.mode), ["random", "none", "fixed", "adaptive"]);
});
test("fixed seed is reproducible", () => {
  const a = runExperiment({ population: 30, epochs: 80, seed: 99 });
  const b = runExperiment({ population: 30, epochs: 80, seed: 99 });
  assert.deepEqual(a, b);
});
test("metrics remain finite and bounded", () => {
  const r = runExperiment({ population: 40, epochs: 120, seed: 6 });
  for (const k of ["meanAllocationScore", "meanEnergy", "minimumActiveRate", "finalActiveRate", "survivalRate"]) {
    assert.ok(Number.isFinite(r[k]), k);
    assert.ok(r[k] >= 0 && r[k] <= 1, k);
  }
});
test("cells have memory and distinct learned role profiles can emerge", () => {
  const r = runExperiment({ population: 100, epochs: 200, seed: 7 });
  assert.ok(r.meanMemoryEntries > 0);
  assert.ok(r.distinctDominantRoles >= 1 && r.distinctDominantRoles <= ACTIONS.length);
});
test("failure and recovery accounting is internally consistent", () => {
  const r = runExperiment({ population: 50, epochs: 160, seed: 12, energyCost: 0.04, energyRecovery: 0.001, recoveryDelay: 4 });
  assert.ok(r.failureEvents >= r.recoveryEvents);
  assert.ok(r.survivalRate >= 0 && r.survivalRate <= 1);
});
test("benchmark compares all conditions over supplied seeds", () => {
  const r = runBenchmark({ population: 25, epochs: 80, seeds: [10, 11] });
  assert.equal(r.conditions.length, 4);
  assert.ok(r.conditions.every(x => x.runs === 2 && Number.isFinite(x.meanAllocationScore)));
});
test("invalid communication mode is rejected", () => {
  assert.throws(() => runExperiment({ mode: "telepathy" }), /mode must be/);
});
