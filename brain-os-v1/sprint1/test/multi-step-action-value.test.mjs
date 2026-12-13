import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Sprint1Agent} from "../src/agent.mjs";
import {ACTIONS,createBootstrapSequence} from "../src/world.mjs";
import {collectMultiStepValueExperience,MultiStepActionValueModel,RidgeActionValueModel,runMultiStepActionValueExperiment} from "../src/multi-step-action-value.mjs";

test("multi-step action targets include discounted future consequences",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-multistep-")),agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
    const rows=collectMultiStepValueExperience(agent,{seeds:[14601],steps:24,horizon:5,gamma:0.85});
    assert.equal(rows.length,24);
    assert.ok(rows.some(r=>r.horizon===5));
    assert.ok(rows.some(r=>r.horizon<5));
    assert.ok(rows.every(r=>Number.isFinite(r.value)));
    assert.ok(rows.some(r=>Math.abs(r.value)>1e-8));
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});

test("action-value model reports per-action coverage and abstains out of support",()=>{
  const rows=Array.from({length:100},(_,i)=>({z:[i*0.001,0],action:ACTIONS[i%5],value:0.1+0.02*i*0.001,seed:100+Math.floor(i/10)}));
  const model=new MultiStepActionValueModel(rows,{minEffectiveSupport:2});
  const d=model.diagnostics();
  assert.equal(d.totalSamples,100);\n  assert.equal(d.uniqueTrainingSeeds,10);\n  assert.ok(Object.values(d.actions).every(x=>x.uniqueSeeds===10));
  assert.equal(Object.values(d.actions).reduce((s,x)=>s+x.samples,0),50);
  assert.equal(model.estimate([100,100],-1).supported,false);\n  const ridge=new RidgeActionValueModel(rows,{minActionSamples:10});\n  assert.equal(ridge.diagnostics().uniqueTrainingSeeds,10);\n  assert.ok(Number.isFinite(ridge.estimate([0.02,0],ACTIONS[0]).mean));
});

test("Sprint 1.1.3 freezes value model before untouched paired tests and checks stress non-regression",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-sprint113-")),agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
    const r=runMultiStepActionValueExperiment(agent,{
      trainSeeds:[14601,14602,14603,14604],uncertaintyCalibrationSeeds:[14701,14702],
      validationSeeds:[14801,14802],testSeeds:[14901,14902,14903],
      changedDynamicsSeeds:[15001,15002],alternateSensorSeeds:[15101,15102],
      steps:35,horizon:4
    });
    assert.equal(r.protocol.seedSplitsDisjoint,true);
    assert.equal(r.protocol.frozenBeforeTest,true);
    assert.equal(r.test.gated.episodes,3);
    assert.equal(r.test.modelOnly.episodes,3);
    assert.ok(Number.isFinite(r.uncertaintyCalibration.empiricalCoverage));
    assert.ok(Number.isFinite(r.pairedEvidence.gatedVsModelOnly.mean));
    assert.equal(typeof r.acceptance.gatePass,"boolean");
    assert.equal(r.diagnosis.trainActionCounts[-1]+r.diagnosis.trainActionCounts[-0.5]+r.diagnosis.trainActionCounts[0]+r.diagnosis.trainActionCounts[0.5]+r.diagnosis.trainActionCounts[1],140);\n    assert.equal(r.diagnosis.trainingUniqueSeeds,4);\n    assert.ok(["local-kernel","quadratic-ridge"].includes(r.selectedModel));\n    assert.equal(r.modelComparison.length,2);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
