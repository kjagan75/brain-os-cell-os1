import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { runSensorShiftNormalizationExperiment } from "../src/sensor-shift-normalization.mjs";

test("E1.1 fits sensor alignment only on disjoint paired observations and evaluates on fresh seeds",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-e11-")),agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:300}));
    const result=runSensorShiftNormalizationExperiment(agent,{
      trainingSeeds:Array.from({length:8},(_,i)=>19500+i),
      alignmentSeeds:[19600,19601,19602,19603],
      calibrationSeeds:[19700,19701,19702,19703],
      validationSeeds:[19800,19801],
      testSeeds:[19900,19901,19902],
      steps:32,horizon:6,bootstrapSamples:200
    });
    assert.equal(result.protocol.seedSplitsDisjoint,true);
    assert.equal(result.protocol.pairedSensorStreams,true);
    assert.equal(result.protocol.hiddenSimulatorStateUsed,false);
    assert.equal(result.protocol.productionEstimatorChanged,false);
    assert.equal(result.protocol.actionSelectionChanged,false);
    assert.equal(result.samples.training,256);
    assert.equal(result.samples.alignmentPairs,128);
    assert.equal(result.samples.test,96);
    assert.ok(result.alignment.fitRmse<1e-5,JSON.stringify(result.alignment));
    assert.ok(result.alignment.heldOut.rmse<1e-5,JSON.stringify(result.alignment.heldOut));
    assert.ok(result.distributionShift.standardizedMeanShiftAfter.every(x=>Math.abs(x)<1e-5));
    assert.equal(result.test.pairedAligned.nSeeds,3);
    assert.ok(result.calibration.candidate.supported>0);
    assert.ok(result.calibration.production.supported>0);
    assert.ok(result.test.candidateAligned.supportRate>0);
    assert.ok(result.test.productionAligned.supportRate>0);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});

test("E1.1 rejects overlapping partitions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-e11-overlap-")),agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:300}));
    assert.throws(()=>runSensorShiftNormalizationExperiment(agent,{
      trainingSeeds:[1,2],alignmentSeeds:[2,3],calibrationSeeds:[4],
      validationSeeds:[5],testSeeds:[6],steps:20,bootstrapSamples:100
    }),/seed partitions overlap/);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
