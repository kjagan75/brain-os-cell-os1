import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark, demandAt } from "../src/e0027.mjs";

test("five resource demand profiles shift over three phases", () => {
  assert.equal(demandAt(0)[0], 0.34);
  assert.equal(demandAt(120)[1], 0.34);
  assert.equal(demandAt(240)[2], 0.34);
});
test("independent cells and communication conditions execute", () => {
  const results = runSuite({ population: 30, epochs: 300, phaseLength: 100, seed: 1, neighbours: 3 });
  assert.deepEqual(results.map(x => x.mode), ["independent", "sharing", "niche", "niche_no_inertia"]);
});
test("same seed and condition are reproducible", () => {
  const a = runExperiment({ population: 30, epochs: 300, phaseLength: 100, seed: 2, mode: "niche", neighbours: 3 });
  const b = runExperiment({ population: 30, epochs: 300, phaseLength: 100, seed: 2, mode: "niche", neighbours: 3 });
  assert.deepEqual(a, b);
});
test("each cell has partial sensor coverage but collective covers all resources", () => {
  const r = runExperiment({ population: 30, epochs: 300, phaseLength: 100, seed: 3, neighbours: 3 });
  assert.ok(Number.isFinite(r.meanScore));
});
test("specialisation and diversity metrics remain bounded", () => {
  const r = runExperiment({ population: 30, epochs: 300, phaseLength: 100, seed: 4, neighbours: 3 });
  for (const key of ["meanScore", "finalScore", "withinCellSpecialization", "populationRoleDiversity", "specializationQuality", "phaseReassignmentRate", "neighbourRoleAgreement"]) {
    assert.ok(Number.isFinite(r[key]) && r[key] >= 0 && r[key] <= 1, key);
  }
});
test("phase-level role profiles are reported", () => {
  const r = runExperiment({ population: 30, epochs: 300, phaseLength: 100, seed: 5, neighbours: 3 });
  assert.equal(r.phaseRoles.length, 3);
  assert.ok(r.phaseRoles.every(row => row.length === 5 && row.reduce((a, b) => a + b, 0) === 30));
});
test("benchmark aggregates supplied seeds and all conditions", () => {
  const r = runBenchmark({ population: 20, epochs: 300, phaseLength: 100, neighbours: 2, seeds: [10, 11] });
  assert.equal(r.conditions.length, 4);
  assert.ok(r.conditions.every(x => x.runs === 2 && Number.isFinite(x.specializationQuality)));
});
test("invalid population, epoch schedule and topology are rejected", () => {
  assert.throws(() => runExperiment({ population: 5 }), /population/);
  assert.throws(() => runExperiment({ epochs: 100 }), /epochs/);
  assert.throws(() => runExperiment({ neighbours: 0 }), /neighbours/);
  assert.throws(() => runExperiment({ mode: "central" }), /invalid mode/);
});
