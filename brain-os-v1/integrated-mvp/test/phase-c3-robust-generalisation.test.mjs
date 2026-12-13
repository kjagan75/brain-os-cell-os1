import test from 'node:test';
import assert from 'node:assert/strict';
import {createRobustTask,RobustRuleModel,TASK_FAMILIES,startGoalArticulationNodes,pairedBootstrap} from '../src/robust-generalisation.mjs';

test('observations hide family labels, topology labels, gate location and causal target identity',()=>{
  for(const family of TASK_FAMILIES){const observation=createRobustTask(family,45).observe();
    assert.equal('family' in observation,false);assert.equal('ruleId' in observation,false);assert.equal('targetId' in observation,false);
    assert.equal('topologyKind' in observation,false);assert.equal('gate' in observation,false);
    assert.equal(observation.doors.length,5);
    assert.equal(observation.doors.filter(door=>startGoalArticulationNodes(observation).includes(door.node)).length,1);
    assert.equal(observation.objects.length,5);assert.equal(new Set(observation.objects.map(o=>o.id)).size,5);
    assert.ok(startGoalArticulationNodes(observation).length>0);}
});
test('seeds cover three distinct topologies and randomise object ordering',()=>{
  const topologies=new Set(),orders=new Set();for(let seed=1;seed<=120;seed++){const env=createRobustTask('key',seed);
    topologies.add(env.metadata().topologyKind);orders.add(env.observe().objects.map(o=>o.id).join(','));}
  assert.equal(topologies.size,3);assert.ok(orders.size>100);
});
test('training independently discovers all four action schemas from interventions and goal feedback',()=>{
  const model=new RobustRuleModel();for(let i=0;i<TASK_FAMILIES.length;i++)
    assert.equal(model.discover(createRobustTask(TASK_FAMILIES[i],400+i),{seed:500+i}).discovered,true,TASK_FAMILIES[i]);
  assert.equal(model.snapshot().schemas.length,4);
  for(const [,schema] of model.snapshot().schemas){
    assert.equal(schema.selector,'object-on-start-goal-articulation-door');
    assert.equal(schema.selectorEvidence.candidateCount,5);
    assert.equal(schema.selectorEvidence.positiveCount,1);
    assert.equal(schema.selectorEvidence.negativeCount,4);
  }
});
test('frozen structural transfer identifies the causal object among same-type distractors',()=>{
  const model=new RobustRuleModel();for(let i=0;i<TASK_FAMILIES.length;i++)model.discover(createRobustTask(TASK_FAMILIES[i],600+i),{seed:700+i});model.freeze();
  for(let i=0;i<TASK_FAMILIES.length;i++){const result=model.solveFrozen(createRobustTask(TASK_FAMILIES[i],10000+i));
    assert.equal(result.success,true,TASK_FAMILIES[i]);assert.equal(result.actionsUsed,2);}
});
test('persisted model restores in a fresh instance and remains frozen',()=>{
  const model=new RobustRuleModel();for(let i=0;i<TASK_FAMILIES.length;i++)model.discover(createRobustTask(TASK_FAMILIES[i],800+i),{seed:900+i});
  const snapshot=model.freeze(),restored=RobustRuleModel.restore(JSON.parse(JSON.stringify(snapshot)));
  assert.equal(restored.snapshot().frozen,true);assert.deepEqual(restored.snapshot(),snapshot);
  assert.equal(restored.solveFrozen(createRobustTask('pressure',12345)).success,true);
});
test('adaptive and cold-start policies obey the same six-action ceiling',()=>{
  const model=new RobustRuleModel();for(let i=0;i<TASK_FAMILIES.length;i++)model.discover(createRobustTask(TASK_FAMILIES[i],1000+i),{seed:1100+i});
  const adaptive=model.solveAdaptive(createRobustTask('switch',23456),{seed:8,maxActions:6});
  const cold=model.solveColdStart(createRobustTask('switch',23456),{seed:9,maxActions:6});
  assert.ok(adaptive.actionsUsed<=6);assert.ok(cold.actionsUsed<=6);
});
test('paired bootstrap reports a deterministic confidence interval over matched tasks',()=>{
  const rows=Array.from({length:20},(_,i)=>({a:{success:true},b:{success:i<10}}));
  const result=pairedBootstrap(rows,'a','b',policy=>Number(policy.success),{replicates:1000,seed:7});
  assert.equal(result.pairs,20);assert.equal(result.pairedMeanDifference,.5);assert.ok(result.ci95[0]<=.5&&result.ci95[1]>=.5);
});
test('adaptive updates cannot mutate frozen model state through shared references',()=>{
  const model=new RobustRuleModel();for(let i=0;i<TASK_FAMILIES.length;i++)model.discover(createRobustTask(TASK_FAMILIES[i],1500+i),{seed:1600+i});
  const snapshot=model.freeze(),frozen=RobustRuleModel.restore(snapshot),mutable=RobustRuleModel.restore({...snapshot,frozen:false});
  const before=JSON.stringify(frozen.snapshot());mutable.solveAdaptive(createRobustTask('key',45678),{seed:5,maxActions:6});
  assert.equal(JSON.stringify(frozen.snapshot()),before);
});
