import test from "node:test";import assert from "node:assert/strict";import {runExperiment,runSuite} from "../src/e002.mjs";
test("100 identical-genome cells; evolution disabled",()=>{const r=runExperiment({epochs:12});assert.equal(r.population,100);assert.equal(r.genomeCount,1);assert.equal(r.evolution,false);});
test("fixed seed is reproducible",()=>assert.deepEqual(runExperiment({seed:41,epochs:30}),runExperiment({seed:41,epochs:30})));
test("three ablation conditions are produced",()=>{const [a,b,c]=runSuite({epochs:20,seed:9});assert.equal(a.communication,true);assert.equal(b.learning,false);assert.equal(c.learning,true);assert.equal(c.communication,false);});
test("metrics remain bounded",()=>{const r=runExperiment({epochs:30});assert.ok(r.meanAllocationScore>=0&&r.meanAllocationScore<=1);assert.ok(r.meanEnergy>=0&&r.meanEnergy<=1.2);assert.ok(r.survivalRate>=0&&r.survivalRate<=1);});
test("Hebbian weights adapt with learning and no message use",()=>assert.ok(runExperiment({epochs:40,learning:true,communication:false}).meanHebbianWeightChange>0));
test("evolution cannot be enabled",()=>assert.throws(()=>runExperiment({evolution:true}),/disabled/));