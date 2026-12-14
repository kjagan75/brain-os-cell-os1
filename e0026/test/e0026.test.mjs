import test from "node:test";
import assert from "node:assert/strict";
import { runExperiment, runSuite, runBenchmark } from "../src/e0026.mjs";

test("shared genome, unique identities and initial population",()=>{
 const r=runExperiment({initialPopulation:30,maxPopulation:45,epochs:260,seed:1,mode:"fixed"});
 assert.equal(r.genomeCount,1);assert.equal(r.uniqueCellIds,30);assert.equal(r.initialPopulation,30);
});
test("temporary failures recover without deleting cells",()=>{
 const r=runExperiment({initialPopulation:40,maxPopulation:50,epochs:260,seed:2,mode:"fixed"});
 assert.equal(r.events.failures,8);assert.equal(r.events.recoveries,8);
 assert.equal(r.finalPopulation,40);assert.equal(r.finalActivePopulation,40);
});
test("new cells join in modes that permit joining",()=>{
 const r=runExperiment({initialPopulation:30,maxPopulation:45,joinCount:5,epochs:260,seed:3,mode:"no_reproduction"});
 assert.equal(r.events.joined,5);assert.equal(r.finalPopulation,32);
});
test("permanent departures are recorded",()=>{
 const r=runExperiment({initialPopulation:40,maxPopulation:50,epochs:260,seed:4,mode:"no_reproduction",joinCount:0});
 assert.equal(r.events.left,4);assert.equal(r.finalPopulation,36);
});
test("reproduction creates offspring that inherit the shared genome",()=>{
 const r=runExperiment({initialPopulation:40,maxPopulation:55,epochs:300,seed:5,mode:"no_join",reproductionProbability:0.2});
 assert.ok(r.events.births>0);assert.equal(r.genomeCount,1);assert.equal(r.uniqueCellIds,40+r.events.births);
});
test("full dynamic population exercises join, leave and reproduction",()=>{
 const r=runExperiment({initialPopulation:40,maxPopulation:55,epochs:300,seed:6,joinCount:5,reproductionProbability:0.2});
 assert.equal(r.events.joined,5);assert.ok(r.events.left>0);assert.ok(r.events.births>0);
});
test("all four population ablations execute",()=>{
 const r=runSuite({initialPopulation:30,maxPopulation:45,epochs:260,seed:7});
 assert.deepEqual(r.map(x=>x.mode),["full","no_reproduction","no_join","fixed"]);
});
test("fixed seed is reproducible",()=>{
 const a=runExperiment({initialPopulation:30,maxPopulation:45,epochs:260,seed:8});
 const b=runExperiment({initialPopulation:30,maxPopulation:45,epochs:260,seed:8});
 assert.deepEqual(a,b);
});
test("metrics and population bounds are valid",()=>{
 const r=runExperiment({initialPopulation:30,maxPopulation:45,epochs:260,seed:9});
 assert.ok(Number.isFinite(r.meanScore)&&r.meanScore>=0&&r.meanScore<=1);
 assert.ok(r.finalPopulation>=1&&r.finalPopulation<=45);
 assert.ok(r.peakPopulation<=45);assert.ok(r.roleDiversity>=0&&r.roleDiversity<=1);
 assert.equal(r.populationHistory.length,260);
});
test("benchmark aggregates supplied seeds",()=>{
 const r=runBenchmark({initialPopulation:20,maxPopulation:30,epochs:260,seeds:[21,22]});
 assert.equal(r.conditions.length,4);assert.ok(r.conditions.every(x=>x.runs===2&&Number.isFinite(x.meanScore)));
});
test("invalid population, mode and schedule are rejected",()=>{
 assert.throws(()=>runExperiment({initialPopulation:5}),/initialPopulation/);
 assert.throws(()=>runExperiment({maxPopulation:5}),/maxPopulation/);
 assert.throws(()=>runExperiment({mode:"central"}),/mode must be/);
 assert.throws(()=>runExperiment({failureEpoch:400}),/failure schedule/);
});
