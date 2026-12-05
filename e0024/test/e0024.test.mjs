import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, demandAt, runExperiment, runSuite, runBenchmark } from "../src/e0024.mjs";

test("identical genomes are retained across the population", () => {
  const r = runExperiment({ population: 40, epochs: 80, seed: 1 });
  assert.equal(r.genomeCount, 1);
});
test("demand generation is deterministic and persistent", () => {
  const randomA = (() => { let n = 0; return () => ((n++ * 37) % 100) / 100; })();
  const randomB = (() => { let n = 0; return () => ((n++ * 37) % 100) / 100; })();
  const previous = [0.7, 0.1, 0.08, 0.07, 0.05];
  const a = demandAt(0, randomA, previous, 0.8);
  const b = demandAt(0, randomB, previous, 0.8);
  assert.deepEqual(a, b);
  assert.ok(Math.abs(a.demand.reduce((x, y) => x + y, 0) - 1) < 1e-10);
  assert.ok(a.demand.reduce((sum, x, i) => sum + Math.abs(x - previous[i]), 0) < 0.5);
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
test("cells retain local observations and can develop different dominant roles", () => {
  const r = runExperiment({ population: 100, epochs: 200, seed: 7 });
  assert.ok(r.meanMemoryEntries > 0);
  assert.ok(r.distinctDominantRoles >= 1 && r.distinctDominantRoles <= ACTIONS.length);
});
test("failure and recovery accounting is internally consistent", () => {
  const r = runExperiment({ population: 50, epochs: 160, seed: 12, energyCost: 0.04, energyRecovery: 0.001, recoveryDelay: 4 });
  assert.ok(r.failureEvents >= r.recoveryEvents);
  assert.ok(r.survivalRate >= 0 && r.survivalRate <= 1);
});
test("communication actually exchanges partial sensor observations", () => {
  const fixed = runExperiment({ population: 40, epochs: 100, seed: 15, mode: "fixed" });
  const adaptive = runExperiment({ population: 40, epochs: 100, seed: 15, mode: "adaptive" });
  assert.ok(fixed.meanMessagesPerEdge > 0);
  assert.ok(adaptive.meanMessagesPerEdge > 0);
  assert.ok(adaptive.meanConnectionTrust >= 0.05 && adaptive.meanConnectionTrust <= 0.98);
});
test("benchmark compares all conditions over supplied seeds", () => {
  const r = runBenchmark({ population: 25, epochs: 80, seeds: [10, 11] });
  assert.equal(r.conditions.length, 4);
  assert.ok(r.conditions.every(x => x.runs === 2 && Number.isFinite(x.meanAllocationScore)));
});
test("invalid communication mode is rejected", () => {
  assert.throws(() => runExperiment({ mode: "telepathy" }), /mode must be/);
});
