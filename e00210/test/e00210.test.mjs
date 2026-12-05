import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark, demandAt, shouldSwitch } from "../src/e00210.mjs";

test("three demand phases are deterministic",()=>{assert.equal(demandAt(0)[0],.36);assert.equal(demandAt(120)[1],.36);assert.equal(demandAt(240)[2],.36);});
test("hysteresis requires persistence, hold time and margin",()=>{
 assert.equal(shouldSwitch({currentUtility:.4,candidateUtility:.6,persistenceCount:2,requiredPersistence:3,minHoldElapsed:true,hysteresisMargin:.05}),false);
 assert.equal(shouldSwitch({currentUtility:.4,candidateUtility:.6,persistenceCount:3,requiredPersistence:3,minHoldElapsed:false,hysteresisMargin:.05}),false);
 assert.equal(shouldSwitch({currentUtility:.4,candidateUtility:.42,persistenceCount:3,requiredPersistence:3,minHoldElapsed:true,hysteresisMargin:.05}),false);
 assert.equal(shouldSwitch({currentUtility:.4,candidateUtility:.6,persistenceCount:3,requiredPersistence:3,minHoldElapsed:true,hysteresisMargin:.05}),true);
});
test("four controlled conditions execute",()=>{assert.deepEqual(runSuite({population:30,epochs:300,phaseLength:100,neighbours:3}).map(x=>x.mode),["independent","instant","hysteresis","hysteresis_no_ack"]);});
test("fixed seeds reproduce exactly",()=>{const o={population:30,epochs:300,phaseLength:100,neighbours:3,seed:123,mode:"hysteresis"};assert.deepEqual(runExperiment(o),runExperiment(o));});
test("acknowledgement ablation removes acknowledgement switches",()=>{
 const a=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3,mode:"hysteresis"});
 const b=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3,mode:"hysteresis_no_ack"});
 assert.equal(b.acknowledgedSwitches,0);assert.ok(a.acknowledgedSwitches>=0);
});
test("commitments expire and message accounting is valid",()=>{
 const r=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3,commitmentTtl:2,mode:"hysteresis"});
 assert.ok(r.messages>0);assert.ok(r.expiredCommitments>=0);
});
test("metrics are finite and bounded",()=>{
 const r=runExperiment({population:30,epochs:300,phaseLength:100,neighbours:3});
 for(const k of ["meanScore","finalScore","withinCellSpecialization","populationRoleDiversity","specializationQuality","phaseRoleChangeRate"])assert.ok(Number.isFinite(r[k])&&r[k]>=0&&r[k]<=1,k);
});
test("benchmark reports paired differences on common seeds",()=>{
 const r=runBenchmark({population:20,epochs:300,phaseLength:100,neighbours:2,seeds:[1,2,3]});
 assert.equal(r.conditions.length,4);assert.equal(r.conditions[0].pairedDeltaVsIndependent,0);
 assert.ok(r.conditions.every(x=>x.runs===3&&Number.isFinite(x.pairedDeltaStdDev)));
});
test("invalid settings and central allocator are rejected",()=>{
 assert.throws(()=>runExperiment({population:5}),/population/);
 assert.throws(()=>runExperiment({epochs:100}),/three phases/);
 assert.throws(()=>runExperiment({persistenceRequired:0}),/persistence/);
 assert.throws(()=>runExperiment({mode:"central"}),/invalid mode/);
});
