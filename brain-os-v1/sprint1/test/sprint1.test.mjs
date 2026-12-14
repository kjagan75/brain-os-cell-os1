import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Sprint1Agent,evaluatePredictionError,evaluateGoalPolicy,evaluateRandomPolicy,evaluateGoalTransfer} from "../src/agent.mjs";
import {createBootstrapSequence,observeWorld} from "../src/world.mjs";
function withDb(run){const dir=mkdtempSync(join(tmpdir(),"brain-os-s1-"));try{return run(join(dir,"brain.sqlite"));}finally{rmSync(dir,{recursive:true,force:true});}}

test("learns two latent factors from four raw sensor channels",()=>withDb(path=>{
 const a=new Sprint1Agent(path);a.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 assert.equal(a.pca.inputSize,4);assert.equal(a.pca.componentCount,2);assert.ok(a.pca.explainedVariance>0.98);assert.equal(a.model.updates,260);a.close();
}));
test("learned latent dynamics beat persistence on held-out transitions",()=>withDb(path=>{
 const a=new Sprint1Agent(path);a.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 const r=evaluatePredictionError(a,{seed:9001,steps:100});assert.ok(r.modelMae<r.persistenceMae,JSON.stringify(r));assert.ok(r.memoryMae<=r.modelMae+1e-12,JSON.stringify(r));a.close();
}));
test("retrieves episodic memories and keeps actions bounded",()=>withDb(path=>{
 const a=new Sprint1Agent(path);a.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 const goal=observeWorld([0.4,-0.2]),choice=a.chooseAction(observeWorld([0.1,-0.2]),a.encode(goal));
 assert.ok([-1,-0.5,0,0.5,1].includes(choice.action));assert.equal(choice.candidatesEvaluated,5);
 const traces=a.runEpisode({seed:1001,episode:1,steps:4,goalObservation:goal});
 assert.equal(traces.length,4);assert.ok(traces.some(t=>t.retrievedExperienceIds.length>0));assert.ok(traces.every(t=>t.predictionError.length===2));a.close();
}));
test("restart restores representation, model and memory, then learning continues",()=>withDb(path=>{
 const goal=observeWorld([0.4,-0.2]),first=new Sprint1Agent(path);first.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 first.runEpisode({seed:2001,episode:1,steps:5,goalObservation:goal});const before={updates:first.model.updates,experiences:first.memory.experienceCount};first.close();
 const restarted=new Sprint1Agent(path);assert.equal(restarted.restore(),true);assert.equal(restarted.model.updates,before.updates);assert.equal(restarted.memory.experienceCount,before.experiences);
 const predBefore=restarted.model.predict(restarted.encode(goal),0.5);restarted.runEpisode({seed:2002,episode:2,steps:5,goalObservation:goal});
 assert.equal(restarted.model.updates,before.updates+5);assert.equal(restarted.memory.experienceCount,before.experiences+5);
 assert.notDeepEqual(restarted.model.predict(restarted.encode(goal),0.5).mean,predBefore.mean);restarted.close();
}));

test("learned controller improves a predeclared stable zero-state goal over equal-budget random actions",()=>withDb(path=>{
 const goal=observeWorld([0,0]),a=new Sprint1Agent(path);a.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 const learned=[],random=[];
 for(let seed=9100;seed<9120;seed++){
  const l=evaluateGoalPolicy(a,{seed,steps:35,goalObservation:goal});
  const r=evaluateRandomPolicy(a,{seed,steps:35,goalObservation:goal});
  learned.push(l.initialDistance-l.finalDistance);random.push(r.initialDistance-r.finalDistance);
 }
 const avg=xs=>xs.reduce((s,v)=>s+v,0)/xs.length;
 assert.ok(avg(learned)>avg(random),JSON.stringify({learned:avg(learned),random:avg(random)}));
 a.close();
}));

test("episodic memory changes supported predictions and abstains outside its retrieval radius",()=>withDb(path=>{
 const a=new Sprint1Agent(path),rows=createBootstrapSequence({seed:41,steps:260});a.bootstrap(rows);
 const sample=rows[80],z=a.encode(sample.observation),base=a.model.predict(z,sample.action),remembered=a.predictWithMemory(z,sample.action);
 assert.ok(remembered.memoryUsed>0);assert.notDeepEqual(remembered.mean,base.mean);
 const far=a.predictWithMemory([100,-100],1);
 assert.equal(far.memoryUsed,0);assert.deepEqual(far.correction,[0,0]);a.close();
}));
test("new goal transfer reports memory, model-only and random policies on paired seeds",()=>withDb(path=>{
 const a=new Sprint1Agent(path);a.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 const r=evaluateGoalTransfer(a,{seeds:[9200,9201,9202,9203],steps:25});
 assert.equal(r.transferGoals.length,2);assert.equal(r.episodes,8);
 for(const goal of r.transferGoals){
  assert.ok(Number.isFinite(goal.memoryMeanImprovement));
  assert.ok(Number.isFinite(goal.modelOnlyMeanImprovement));
  assert.ok(Number.isFinite(goal.randomMeanImprovement));
  assert.ok(goal.memoryWinsVsModelOnly>=0&&goal.memoryWinsVsModelOnly<=4);
 }
 a.close();
}));

test("memory reliability shrinks contradictory local episodes more than consistent episodes",()=> {
 const reliabilityFor=conflict=>withDb(db=>{
  const a=new Sprint1Agent(db),rows=createBootstrapSequence({seed:41,steps:260});a.bootstrap(rows);
  const sample=rows[80],z=a.encode(sample.observation),nextZ=a.encode(sample.nextObservation);
  for(let i=0;i<3;i++){
   const offset=conflict?(i-1)*0.2:0;
   a.memory.commitExperience({episode:900+i,phase:"retrieval-calibration",trace:{z,action:sample.action,nextZ:nextZ.map(v=>v+offset)},snapshot:a.snapshot()});
  }
  const result=a.predictWithMemory(z,sample.action,{limit:3,maxDistance:0.1,bandwidth:0.04});
  a.close();return result;
 });
 const consistent=reliabilityFor(false),conflicting=reliabilityFor(true);
 assert.equal(consistent.memoryUsed,3);assert.equal(conflicting.memoryUsed,3);
 assert.ok(consistent.memoryReliability>conflicting.memoryReliability,JSON.stringify({consistent,conflicting}));
 assert.ok(conflicting.residualDispersion>consistent.residualDispersion);
});

import { runRetrievalExperiment } from "../src/retrieval-experiment.mjs";
test("retrieval experiment freezes calibration before disjoint policy and transfer tests",()=>withDb(path=>{
 const a=new Sprint1Agent(path);a.bootstrap(createBootstrapSequence({seed:41,steps:260}));
 const r=runRetrievalExperiment(a,{calibrationMemorySeeds:[13001,13002],calibrationQuerySeeds:[13101,13102],
  validationSeeds:[13201,13202],testSeeds:[13301,13302,13303],dynamicsSeeds:[13401,13402],sensorSeeds:[13501,13502]});
 assert.equal(r.protocol.settingsFrozenBeforeFinalTest,true);
 assert.equal(r.protocol.testSeedsDisjoint,true);
 assert.equal(r.memoryBank.insertedExperiences,80);
 assert.ok(r.selected.config.maxDistance>0);
 assert.equal(r.finalPolicies.episodes,3);
 assert.equal(r.changedDynamics.episodes,2);
 assert.equal(r.changedSensorMapping.episodes,2);
 assert.ok(Number.isFinite(r.changedDynamicsPrediction.memoryMae));
 assert.ok(Number.isFinite(r.changedSensorPrediction.memoryMae));
 assert.equal(r.finalPolicies.totalActionSteps,3*35);
 a.close();
}));
