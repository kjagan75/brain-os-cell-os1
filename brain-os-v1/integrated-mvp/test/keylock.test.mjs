import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {BrainOS} from "../src/brain.mjs";
import {createKeyLockWorld} from "../src/keylock-world.mjs";

function withDb(fn){
  const dir=mkdtempSync(join(tmpdir(),"brain-os-mvp-")),path=join(dir,"brain.sqlite");
  try{return fn(path);}finally{rmSync(dir,{recursive:true,force:true});}
}

test("integrated loop solves 20 distinct held-out layouts and crosses each mandatory door",()=>{
  const seeds=Array.from({length:20},(_,i)=>300+i);
  const signatures=new Set(seeds.map(seed=>JSON.stringify(createKeyLockWorld(seed).layout)));
  assert.equal(signatures.size,20,"held-out seeds must produce 20 distinct layouts");
  for(const seed of seeds){
    withDb(path=>{
      const world=createKeyLockWorld(seed),brain=new BrainOS(path),result=brain.runEpisode(world,{maxSteps:100});
      assert.equal(result.success,true,JSON.stringify({seed,result}));
      assert.equal(result.hasKey,true);
      assert.ok(result.trace.some(row=>row.position[0]===world.layout.door[0]&&row.position[1]===world.layout.door[1]),"must cross mandatory door");
      assert.ok(result.trace.some(row=>row.decision.reason==="maximum-information-gain"),"exploration must use measured information gain");
      brain.close();
    });
  }
});

test("multi-step learned predictions drive decisions after SQLite restart",()=>{
  withDb(path=>{
    const seed=42,initial=createKeyLockWorld(seed).observe(),first=new BrainOS(path);
    assert.equal(first.predict(initial,"right").supported,false);
    const trained=first.runEpisode(createKeyLockWorld(seed),{maxSteps:100});
    assert.equal(trained.success,true);
    const trainedSteps=trained.steps,experienceCount=first.experienceCount,firstAction=trained.trace[0].decision.action;
    first.close();
    const restarted=new BrainOS(path);
    assert.equal(restarted.predict(initial,firstAction).supported,true);
    const reused=restarted.runEpisode(createKeyLockWorld(seed),{maxSteps:100,episode:2});
    assert.equal(reused.success,true);
    assert.ok(reused.modelDrivenDecisions>0,"multi-step model path must drive action selection");
    assert.ok(reused.steps<trainedSteps,"reused model should reduce steps after restart");
    assert.ok(restarted.experienceCount>experienceCount);
    restarted.close();
  });
});

test("learned and shortest-path planners solve; random baseline is measured under equal budgets",()=>{
  const summary={learned:[],shortestPath:[],random:[]};
  const seeds=Array.from({length:10},(_,i)=>200+i);
  assert.equal(new Set(seeds.map(seed=>JSON.stringify(createKeyLockWorld(seed).layout))).size,10,
    "baseline seeds must produce distinct layouts");
  for(const seed of seeds){
    for(const policy of Object.keys(summary)){
      withDb(path=>{
        const brain=new BrainOS(path),result=brain.runEpisode(createKeyLockWorld(seed),{maxSteps:100,policy});
        if(policy!=="random")assert.equal(result.success,true,JSON.stringify({seed,policy,result}));
        summary[policy].push(result.steps);
        brain.close();
      });
    }
  }
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const metrics=Object.fromEntries(Object.entries(summary).map(([k,v])=>[k,{meanSteps:Number(mean(v).toFixed(2)),maxSteps:Math.max(...v)}]));
  console.log("KEYLOCK_EQUAL_BUDGET_BENCHMARK",JSON.stringify(metrics));
  assert.equal(summary.learned.length,10);
  assert.equal(summary.shortestPath.length,10);
  assert.equal(summary.random.length,10);
});
