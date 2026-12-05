import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark, demandAt } from "../src/e0028.mjs";

test("demand shifts across the three workload phases", () => {
  assert.equal(demandAt(0)[0], 0.36);
  assert.equal(demandAt(120)[1], 0.36);
  assert.equal(demandAt(240)[2], 0.36);
});
test("all four decentralized coordination conditions run", () => {
  const results = runSuite({ population: 30, epochs: 300, phaseLength: 100, neighbours: 3 });
  assert.deepEqual(results.map(x => x.mode), ["independent", "broadcast", "negotiation", "negotiation_no_commitment"]);
});
test("same seed and condition are deterministic", () => {
  const options = { population: 30, epochs: 300, phaseLength: 100, neighbours: 3, seed: 88, mode: "negotiation" };
  assert.deepEqual(runExperiment(options), runExperiment(options));
});
test("capacity negotiation emits bounded communication metrics", () => {
  const r = runExperiment({ population: 30, epochs: 300, phaseLength: 100, neighbours: 3, mode: "negotiation" });
  assert.ok(r.messageCount > 0);
  assert.ok(r.meanMessagesPerCellEpoch > 0);
  assert.ok(r.meanScore >= 0 && r.meanScore <= 1);
});
test("specialization, balance and role-change metrics are bounded", () => {
  const r = runExperiment({ population: 30, epochs: 300, phaseLength: 100, neighbours: 3 });
  for (const key of ["withinCellSpecialization", "populationRoleDiversity", "specializationQuality", "phaseRoleChangeRate", "supplyBalance"]) {
    assert.ok(Number.isFinite(r[key]) && r[key] >= 0 && r[key] <= 1, key);
  }
});
test("phase-specific role profiles account for every cell", () => {
  const r = runExperiment({ population: 30, epochs: 300, phaseLength: 100, neighbours: 3 });
  assert.equal(r.phaseRoles.length, 3);
  assert.ok(r.phaseRoles.every(row => row.length === 5 && row.reduce((a, b) => a + b, 0) === 30));
});
test("benchmark aggregates exactly the requested seeds and conditions", () => {
  const r = runBenchmark({ population: 20, epochs: 300, phaseLength: 100, neighbours: 2, seeds: [3, 4, 5] });
  assert.deepEqual(r.seeds, [3, 4, 5]);
  assert.equal(r.conditions.length, 4);
  assert.ok(r.conditions.every(c => c.runs === 3 && Number.isFinite(c.meanScore)));
});
test("invalid configuration and unsupported central allocator are rejected", () => {
  assert.throws(() => runExperiment({ population: 5 }), /population/);
  assert.throws(() => runExperiment({ epochs: 100 }), /epochs/);
  assert.throws(() => runExperiment({ neighbours: 0 }), /neighbours/);
  assert.throws(() => runExperiment({ mode: "central" }), /invalid mode/);
});
