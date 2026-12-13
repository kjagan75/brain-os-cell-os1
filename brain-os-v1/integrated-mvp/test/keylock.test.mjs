import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BrainOS } from "../src/brain.mjs";
import { createKeyLockWorld } from "../src/keylock-world.mjs";

function withDb(fn){
  const dir=mkdtempSync(join(tmpdir(),"brain-os-mvp-")),path=join(dir,"brain.sqlite");
  try{return fn(path);}finally{rmSync(dir,{recursive:true,force:true});}
}

test("integrated cognitive loop solves both held-out Key-Lock layouts",()=>{
  for(const seed of [42,43,44,45]){
    withDb(path=>{
      const brain=new BrainOS(path),result=brain.runEpisode(createKeyLockWorld(seed),{maxSteps:100});
      assert.equal(result.success,true,JSON.stringify({seed,result}));
      assert.equal(result.hasKey,true);
      assert.ok(result.steps<=100);
      const door=seed%2===0?[3,2]:[3,4];
      assert.ok(result.trace.some(row=>row.position[0]===door[0]&&row.position[1]===door[1]),"must pass through locked door");
      assert.ok(brain.experienceCount>0);
      brain.close();
    });
  }
});

test("prediction support grows from observed transitions and persists across restart",()=>{
  withDb(path=>{
    const first=new BrainOS(path);
    const initialObservation=createKeyLockWorld(42).observe();
    const firstDecision=first.chooseAction(initialObservation);
    const beforeRestartPrediction=first.predict(initialObservation,firstDecision.action);
    assert.equal(beforeRestartPrediction.supported,false);
    const result=first.runEpisode(createKeyLockWorld(42),{maxSteps:100});
    assert.equal(result.success,true);
    const known=[...first.transitions.entries()].find(([,v])=>v.count>0);
    assert.ok(known);
    const countBefore=first.experienceCount;
    first.close();
    const restarted=new BrainOS(path);
    assert.ok(restarted.transitions.size>0);
    assert.equal(restarted.predict(initialObservation,firstDecision.action).supported,true);
    assert.equal(restarted.experienceCount,countBefore);
    const [key,row]=known;
    assert.deepEqual(restarted.transitions.get(key),row);
    const second=restarted.runEpisode(createKeyLockWorld(42),{maxSteps:100,episode:2});
    assert.equal(second.success,true);
    assert.ok(second.steps<result.steps,"retained map should shorten the second episode");
    assert.ok(restarted.experienceCount>countBefore);
    restarted.close();
  });
});

test("unsupported state-action pairs are explicitly marked before experience",()=>{
  withDb(path=>{
    const brain=new BrainOS(path),obs=createKeyLockWorld(42).observe();
    const prediction=brain.predict(obs,"right");
    assert.equal(prediction.supported,false);
    assert.equal(prediction.uncertainty,1);
    brain.close();
  });
});
