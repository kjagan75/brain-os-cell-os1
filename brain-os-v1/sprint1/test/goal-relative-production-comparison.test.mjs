import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { runGoalRelativeProductionComparison } from "../src/goal-relative-production-comparison.mjs";

test("E1 compares frozen goal-relative candidate with selected local-kernel on disjoint partitions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-e1-comparison-"));
  const agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:300}));
    const result=runGoalRelativeProductionComparison(agent,{
      trainingSeeds:Array.from({length:8},(_,i)=>18800+i),
      modelSelectionSeeds:[18900,18901],
      uncertaintyCalibrationSeeds:[19000,19001,19002,19003],
      validationSeeds:[19100,19101],
      sameDynamicsSeeds:[19200,19201,19202],
      changedDynamicsSeeds:[19300,19301,19302],
      alternateObservationSeeds:[19400,19401,19402],
      steps:40,horizon:6,bootstrapSamples:300
    });
    assert.equal(result.protocol.seedSplitsDisjoint,true);
    assert.equal(result.protocol.candidateFrozen,true);
    assert.equal(result.protocol.candidateRidge,0.1);
    assert.equal(result.protocol.productionBaseline,"selected local-kernel MultiStepActionValueModel");
    assert.equal(result.protocol.sharedTrainingRows,true);
    assert.equal(result.protocol.productionEstimatorChanged,false);
    assert.equal(result.protocol.actionSelectionChanged,false);
    assert.equal(result.models.candidate.features,10);
    assert.equal(result.models.production.stateBandwidth,0.22);
    assert.equal(result.models.production.minEffectiveSupport,3);
    assert.ok(result.uncertainty.candidate.supportedCalibrationSamples>0);
    assert.ok(result.uncertainty.production.supportedCalibrationSamples>0);\n    assert.equal(result.sampleCounts.validation,80);\n    assert.equal(result.validation.paired.nSeeds,2);
    for(const key of ["sameDynamics","changedDynamics","alternateObservations"]){
      const condition=result[key];
      assert.equal(condition.protocol.observationsOnly,true);
      assert.equal(condition.paired.nSeeds,3);
      assert.equal(condition.paired.pairs.length,3);\n      for(const row of condition.perSeed)assert.equal(row.candidateWithFallback.samples,row.production.samples);
      assert.ok(condition.support.candidateRate>=0&&condition.support.candidateRate<=1);
      assert.ok(condition.support.candidateFallbackRate>=0&&condition.support.candidateFallbackRate<=1);
      assert.ok(condition.support.candidateFallback+condition.support.candidateSupported===condition.support.total);
    }
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});

test("E1 rejects overlapping seed partitions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-e1-overlap-"));
  const agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:300}));
    assert.throws(()=>runGoalRelativeProductionComparison(agent,{
      trainingSeeds:[1,2],modelSelectionSeeds:[2,3],uncertaintyCalibrationSeeds:[4],
      validationSeeds:[5],sameDynamicsSeeds:[6],changedDynamicsSeeds:[7],alternateObservationSeeds:[8],
      steps:20,bootstrapSamples:100
    }),/seed partitions overlap/);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
