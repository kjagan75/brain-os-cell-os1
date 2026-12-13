import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnlabelledSensorTask } from '../src/unlabelled-sensor-environment.mjs';
import { ExperienceRepresentationLearner } from '../src/experience-representation-learner.mjs';
import { UnlabelledCausalExperience } from '../src/unlabelled-causal-experience.mjs';
import { UnlabelledCompositionalPlanner } from '../src/unlabelled-compositional-planner.mjs';

const program={rules:[
 {archetype:0,actionToken:'u0',fact:'f0',requires:[],effectChannel:0},
 {archetype:1,actionToken:'u1',fact:'f1',requires:['f0'],effectChannel:1},
 {archetype:2,actionToken:'u2',fact:'f2',requires:['f1'],effectChannel:2}
]};
const make=(seed)=>createUnlabelledSensorTask({seed,program,noise:0.02});
function representation(){
 const learner=new ExperienceRepresentationLearner({distanceThreshold:0.55,minClusterSupport:2});
 for(const seed of [501,502,503,504])learner.observe(make(seed).observe());
 learner.freeze();return learner;
}
function collect(task,experience,episodeId){
 task.reset();const objects=task.observe().objects;
 const attempt=(entityId,actionToken)=>{
  const before=task.observe(),result=task.step({entityId,actionToken});
  experience.observeIntervention({beforeObservation:before,action:{entityId,actionToken},result,episodeId});
  return result.changed;
 };
 for(const token of ['u1','u2'])for(const object of objects)attempt(object.entityId,token);
 for(const object of objects)if(attempt(object.entityId,'u0'))break;
 for(const object of objects)attempt(object.entityId,'u2');
 for(const object of objects)if(attempt(object.entityId,'u1'))break;
 for(const object of objects)if(attempt(object.entityId,'u2'))break;
}
function learnedPlanner(){
 const rep=representation(),task=make(520),experience=new UnlabelledCausalExperience({representation:rep});
 for(let i=0;i<3;i++)collect(task,experience,'planner-train-'+i);
 return new UnlabelledCompositionalPlanner({representation:rep,causalModel:experience.infer()});
}

test('C.5.4 derives action order from learned prerequisite evidence, not semantic labels',()=>{
 const planner=learnedPlanner(),plan=planner.plan({budget:12});
 assert.equal(plan.status,'ready');
 assert.equal(plan.steps.length,3);
 assert.deepEqual(plan.steps.map(step=>step.actionToken),['u0','u1','u2']);
 assert.ok(plan.steps.every(step=>/^r[0-9]+$/.test(step.clusterId)));
});

test('C.5.4 executes learned composition on held-out sensor variants and layouts',()=>{
 const planner=learnedPlanner();
 for(const seed of [601,602,603,604,605,606,607,608,609,610,611,612]){
  const task=make(seed),result=planner.execute(task,{budget:12});
  assert.equal(result.success,true,'held-out seed '+seed+' should solve');
  assert.ok(result.actions<=12);
  assert.equal(result.steps.length,3);
  assert.deepEqual(result.steps.map(step=>step.actionToken),['u0','u1','u2']);
 }
});

test('C.5.4 abstains on causal cycles and invalid budgets',()=>{
 const rep=representation();
 const cycle={effects:[{objectType:'r1',property:'s0',from:0,to:1,actionTypes:['r1|u0']},{objectType:'r2',property:'s1',from:0,to:1,actionTypes:['r2|u1']}],
 dependencies:[
  {action:{objectType:'r1',verb:'u0'},enablingActions:[{action:'r2|u1'}]},
  {action:{objectType:'r2',verb:'u1'},enablingActions:[{action:'r1|u0'}]}
 ]};
 const planner=new UnlabelledCompositionalPlanner({representation:rep,causalModel:cycle});
 assert.equal(planner.plan({budget:12}).reason,'causal-cycle');
 assert.equal(planner.plan({budget:0}).reason,'invalid-budget');
});
