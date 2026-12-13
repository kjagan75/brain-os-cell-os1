import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { runConditionalUncertaintyCalibrationExperiment } from "../src/conditional-uncertainty-calibration.mjs";

test("E1.2 freezes estimator parameters and evaluates action-region calibration on untouched seeds",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-e12-")),agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:300}));
    const result=runConditionalUncertaintyCalibrationExperiment(agent,{
      trainingSeeds:Array.from({length:8},(_,i)=>19500+i),
      alignmentSeeds:[19600,19601,19602,19603],
      calibrationSeeds:[20000,20001,20002,20003],
      validationSeeds:[20050,20051],testSeeds:[20100,20101,20102],
      steps:32,horizon:6,minCellSamples:4
    });
    assert.equal(result.protocol.seedSplitsDisjoint,true);
    assert.equal(result.protocol.modelParametersChanged,false);
    assert.equal(result.protocol.plannerChanged,false);
    assert.equal(result.protocol.actionSelectionChanged,false);
    assert.equal(result.protocol.hiddenSimulatorStateUsed,false);
    assert.equal(result.samples.training,256);
    assert.equal(result.samples.alignmentPairs,128);
    assert.equal(result.samples.untouchedTest,96);
    assert.equal(result.test.candidate.byActionRegion["0|near"].calibrationSource==="action-region" ||
      result.test.candidate.byActionRegion["0|near"].calibrationSource==="pooled",true);
    assert.ok(result.calibration.candidate.fallbackCells>0);
    assert.ok(result.test.candidate.aggregate.samples>0);
    assert.ok(result.test.production.aggregate.samples>0);
    assert.ok(result.subgroupGates.candidate.length>0 && result.subgroupGates.candidate.length<=15);\n    assert.ok(result.subgroupGates.candidate.every(x=>x.adequatelyPowered));
    assert.ok(result.test.candidate.aggregate.meanIntervalWidth>0);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});

test("E1.2 rejects overlapping calibration and untouched partitions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-e12-overlap-")),agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:300}));
    assert.throws(()=>runConditionalUncertaintyCalibrationExperiment(agent,{
      trainingSeeds:[1,2],alignmentSeeds:[3,4],calibrationSeeds:[5,6],
      validationSeeds:[7],testSeeds:[7],steps:20
    }),/seed partitions overlap/);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
