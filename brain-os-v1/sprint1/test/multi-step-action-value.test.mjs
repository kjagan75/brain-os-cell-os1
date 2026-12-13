import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Sprint1Agent} from "../src/agent.mjs";
import {ACTIONS,createBootstrapSequence} from "../src/world.mjs";
import {collectMultiStepValueExperience,MultiStepActionValueModel,runMultiStepActionValueExperiment} from "../src/multi-step-action-value.mjs";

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
  const rows=Array.from({length:50},(_,i)=>({z:[i*0.001,0],action:ACTIONS[i%5],value:0.1,seed:1}));
  const model=new MultiStepActionValueModel(rows,{minEffectiveSupport:2});
  const d=model.diagnostics();
  assert.equal(d.totalSamples,50);
  assert.equal(Object.values(d.actions).reduce((s,x)=>s+x.samples,0),50);
  assert.equal(model.estimate([100,100],-1).supported,false);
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
    assert.equal(r.diagnosis.trainActionCounts[-1]+r.diagnosis.trainActionCounts[-0.5]+r.diagnosis.trainActionCounts[0]+r.diagnosis.trainActionCounts[0.5]+r.diagnosis.trainActionCounts[1],140);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
