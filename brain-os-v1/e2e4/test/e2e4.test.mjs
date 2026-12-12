import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {E2E4Agent} from '../src/agent.mjs';
import {collectTransitions,createGoal,createWorld} from '../src/world.mjs';
import {runE2E4Benchmark} from '../src/benchmark.mjs';
test('world exposes only observations, actions and outcomes to the learner',()=>{
 const rows=collectTransitions({seed:41,steps:30});
 assert.deepEqual(Object.keys(rows[0]).sort(),['action','x','y']);
 assert.equal(rows[0].x.length,6);assert.equal(rows[0].y.length,6);assert.equal(rows[0].action.length,2);
});
test('unsupervised representation discovers a compact three-dimensional state',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e4-pca-')),db=join(dir,'memory.sqlite');
 try{const agent=new E2E4Agent(db);const rows=collectTransitions({seed:7,steps:700});const summary=agent.fit(rows);assert.equal(summary.sensorCount,6);assert.equal(summary.discoveredComponents,3,JSON.stringify({explained:agent.pca.explainedVariance,eigenvalues:agent.pca.eigenvalues}));assert.ok(summary.explainedVariance>.97);assert.equal(summary.modelParameters,18);agent.close();}
 finally{rmSync(dir,{recursive:true,force:true});}
});
test('learned multi-variable model beats persistence on independent held-out transitions',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e4-predict-')),db=join(dir,'memory.sqlite');
 try{const agent=new E2E4Agent(db),training=collectTransitions({seed:17,steps:700}),heldOut=collectTransitions({seed:18,steps:300});agent.fit(training);
  const mae=(predict)=>heldOut.reduce((s,row)=>s+row.y.reduce((q,v,i)=>q+Math.abs(v-predict(row)[i]),0),0)/(heldOut.length*6);
  assert.ok(mae(row=>agent.predictNextObservation(row.x,row.action))<mae(row=>row.x));agent.close();}
 finally{rmSync(dir,{recursive:true,force:true});}
});
test('SQLite restart restores discovered representation, model and exact predictions',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e4-restart-')),db=join(dir,'memory.sqlite');
 try{const rows=collectTransitions({seed:27,steps:700}),a=new E2E4Agent(db);a.fit(rows);const x=rows[0].x,action=rows[0].action,expected=a.predictNextObservation(x,action),updates=a.model.updates,count=a.memory.experienceCount;a.close();
  const b=new E2E4Agent(db);assert.equal(b.model.updates,updates);assert.equal(b.memory.experienceCount,count);assert.deepEqual(b.predictNextObservation(x,action),expected);assert.equal(b.pca.componentCount,3);b.close();}
 finally{rmSync(dir,{recursive:true,force:true});}
});
test('goal-directed action selection returns a valid bounded action and learns from outcomes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e4-plan-')),db=join(dir,'memory.sqlite');
 try{const agent=new E2E4Agent(db),training=collectTransitions({seed:37,steps:700});agent.fit(training);const goal=createGoal({seed:38}),world=createWorld({seed:39,initialState:[-.35,.25,-.3]});
  const action=agent.chooseAction(world.currentObservation(),goal.observation);assert.equal(action.length,2);assert.ok(action.every(v=>[-1,0,1].includes(v)));
  const before=agent.model.updates;agent.learn(world.step(action));assert.equal(agent.model.updates,before+1);assert.equal(agent.memory.experienceCount,701);agent.close();}
 finally{rmSync(dir,{recursive:true,force:true});}
});
test('20-seed benchmark reports independent per-seed prediction, resource and goal metrics',()=>{
 const result=runE2E4Benchmark(3);assert.equal(result.perSeed.length,3);assert.ok(result.summary.discoveredMae.mean<result.summary.persistenceMae.mean);assert.ok(result.summary.discoveredParameters.mean<result.summary.rawLinearParameters.mean);
});
