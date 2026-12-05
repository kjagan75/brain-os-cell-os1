import test from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, runExperiment, runSuite, runBenchmark } from "../src/e0025.mjs";

test("identical genome and controlled permanent cell loss",()=>{
 const r=runExperiment({population:40,epochs:300,seed:1,removalFraction:0.25});
 assert.equal(r.genomeCount,1);assert.equal(r.removedCells,10);assert.equal(r.finalActiveRate,0.75);
});
test("all four network topologies execute",()=>{
 const r=runSuite({population:30,epochs:300,seed:2});
 assert.deepEqual(r.map(x=>x.topology),["none","ring","random","adaptive"]);
});
test("fixed seed is reproducible",()=>{
 const a=runExperiment({population:30,epochs:300,seed:3,topology:"adaptive"});
 const b=runExperiment({population:30,epochs:300,seed:3,topology:"adaptive"});
 assert.deepEqual(a,b);
});
test("shock and recovery metrics are bounded",()=>{
 const r=runExperiment({population:40,epochs:300,seed:4});
 for(const k of ["meanScore","preShockScore","postShockScore","finalScore","minimumActiveRate","finalActiveRate","roleDiversity","specializationIndex","roleStability"])
  assert.ok(Number.isFinite(r[k]),k);
 assert.ok(r.minimumActiveRate>=0&&r.minimumActiveRate<=1);
 assert.ok(r.finalActiveRate>=0&&r.finalActiveRate<=1);
 assert.ok(r.specializationIndex>=0&&r.specializationIndex<=1);
 assert.ok(r.roleStability>=0&&r.roleStability<=1);
 assert.equal(r.roleCounts.reduce((s,x)=>s+x,0),30);
});
test("specialization metrics cover every resource role",()=>{
 const r=runExperiment({population:50,epochs:300,seed:5});
 assert.equal(r.roleCounts.length,ACTIONS.length);
 assert.ok(r.roleDiversity>=0&&r.roleDiversity<=1);
});
test("benchmark aggregates supplied seeds",()=>{
 const r=runBenchmark({population:20,epochs:300,seeds:[11,12]});
 assert.equal(r.conditions.length,4);
 assert.ok(r.conditions.every(x=>x.runs===2&&Number.isFinite(x.meanScore)));
});
test("invalid topology and shock settings are rejected",()=>{
 assert.throws(()=>runExperiment({topology:"mesh"}),/topology must be/);
 assert.throws(()=>runExperiment({demandShockEpoch:5}),/demandShockEpoch/);
});
