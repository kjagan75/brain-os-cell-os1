import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { runStateActionRepresentationDiagnostic } from "../src/state-action-representation-diagnostic.mjs";

test("state/action representation diagnostic compares frozen candidates on disjoint untouched seeds",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-representation-"));
  const agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
    const result=runStateActionRepresentationDiagnostic(agent,{
      trainSeeds:[17000,17001,17002,17003],
      selectionSeeds:[17100,17101,17102,17103],
      untouchedSeeds:[17200,17201,17202,17203],
      steps:24,horizon:6,gamma:0.85
    });
    assert.equal(result.protocol.seedSplitsDisjoint,true);
    assert.equal(result.protocol.observationOnly,true);
    assert.equal(result.protocol.hiddenSimulatorStateUsed,false);
    assert.equal(result.protocol.plannerChanged,false);
    assert.equal(result.protocol.estimatorChanged,false);
    assert.equal(result.sampleCounts.trainingSeeds,4);
    assert.equal(result.sampleCounts.selectionSeeds,4);
    assert.equal(result.sampleCounts.untouchedSeeds,4);
    assert.deepEqual(result.selection.map(x=>x.name).sort(),["action-conditioned","goal-relative","latent-quadratic"]);
    assert.ok(result.selectedRepresentation);
    assert.equal(result.untouched.length,3);
    assert.ok(result.untouched.every(x=>Number.isFinite(x.quality.mae)&&Number.isFinite(x.quality.rmse)));
    assert.ok(result.selectedUntouched.samples>0);
    assert.ok(result.featureAblationOnUntouched.length>0);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});

test("representation diagnostic rejects overlapping seed partitions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-representation-overlap-"));
  const agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
    assert.throws(()=>runStateActionRepresentationDiagnostic(agent,{
      trainSeeds:[1,2],selectionSeeds:[2,3],untouchedSeeds:[4]
    }),/seed partitions overlap/);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
