import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark, demandAt, isCommitmentValid } from "../src/e0029.mjs";

test("three demand phases are deterministic and distinct", () => {
  assert.equal(demandAt(0)[0], 0.36);
  assert.equal(demandAt(120)[1], 0.36);
  assert.equal(demandAt(240)[2], 0.36);
});
test("four protocol conditions execute", () => {
  const r=runSuite({population:30,epochs:300,phaseLength:100,neighbours:3});
  assert.deepEqual(r.map(x=>x.mode),["independent","naive","confidence","confidence_no_ack"]);
});
test("same seed reproduces the same result", () => {
  const o={population:30,epochs:300,phaseLength:100,neighbours:3,seed:99,mode:"confidence"};
  assert.deepEqual(runExperiment(o),runExperiment(o));
});
test("commitments expire at their declared TTL", () => {
  const c={action:2,createdAt:10,until:12};
  assert.equal(isCommitmentValid(c,11,2),true);
  assert.equal(isCommitmentValid(c,12,2),true);
  assert.equal(isCommitmentValid(c,13,2),false);
  assert.equal(isCommitmentValid({action:null,createdAt:10,until:12},11,2),false);
});
test("acknowledgements are bounded and only occur in acknowledged protocol", () => {
  const yes=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3,mode:"confidence"});
  const no=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3,mode:"confidence_no_ack"});
  assert.ok(yes.acknowledgements>=0);
  assert.equal(no.acknowledgements,0);
  assert.ok(yes.acknowledgementRate>=0&&yes.acknowledgementRate<=1);
});
test("all score and specialization metrics remain bounded", () => {
  const r=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3});
  for(const k of ["meanScore","finalScore","withinCellSpecialization","populationRoleDiversity","specializationQuality","phaseRoleChangeRate","acknowledgementRate"])
    assert.ok(Number.isFinite(r[k])&&r[k]>=0&&r[k]<=1,k);
});
test("phase role profiles include every cell", () => {
  const r=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3});
  assert.equal(r.phaseRoles.length,3);
  assert.ok(r.phaseRoles.every(x=>x.length===5&&x.reduce((a,b)=>a+b,0)===30));
});
test("benchmark uses requested seeds and four conditions", () => {
  const r=runBenchmark({population:20,epochs:300,phaseLength:100,neighbours:2,seeds:[1,2,3]});
  assert.deepEqual(r.seeds,[1,2,3]);assert.equal(r.conditions.length,4);
  assert.ok(r.conditions.every(x=>x.runs===3&&Number.isFinite(x.meanScore)));
});
test("invalid configuration and central allocator are rejected", () => {
  assert.throws(()=>runExperiment({population:5}),/population/);
  assert.throws(()=>runExperiment({epochs:100}),/epochs/);
  assert.throws(()=>runExperiment({commitmentTtl:30}),/commitmentTtl/);
  assert.throws(()=>runExperiment({mode:"central"}),/invalid mode/);
});
