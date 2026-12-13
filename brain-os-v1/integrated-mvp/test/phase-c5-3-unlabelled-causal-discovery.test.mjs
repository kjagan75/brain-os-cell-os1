import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnlabelledSensorTask } from '../src/unlabelled-sensor-environment.mjs';
import { ExperienceRepresentationLearner } from '../src/experience-representation-learner.mjs';
import { UnlabelledCausalExperience } from '../src/unlabelled-causal-experience.mjs';

const program={rules:[
 {archetype:0,actionToken:'u0',fact:'f0',requires:[],effectChannel:0},
 {archetype:1,actionToken:'u1',fact:'f1',requires:['f0'],effectChannel:1},
 {archetype:2,actionToken:'u2',fact:'f2',requires:['f1'],effectChannel:2}
]};
const make=()=>createUnlabelledSensorTask({seed:520,program,noise:0.02});
function representation(){
 const learner=new ExperienceRepresentationLearner({distanceThreshold:0.55,minClusterSupport:2});
 for(const seed of [501,502,503,504])learner.observe(createUnlabelledSensorTask({seed,program}).observe());
 learner.freeze();
 return learner;
}
function collectEpisode(task,experience,episodeId){
 task.reset();
 const objects=task.observe().objects;
 const attempt=(entityId,actionToken)=>{
  const before=task.observe(),result=task.step({entityId,actionToken});
  experience.observeIntervention({beforeObservation:before,action:{entityId,actionToken},result,episodeId});
  return result.changed;
 };
 for(const token of ['u1','u2'])for(const object of objects)attempt(object.entityId,token);
 for(const object of objects)if(attempt(object.entityId,'u0'))break;
 for(const object of objects)attempt(object.entityId,'u2');
 for(const object of objects)if(attempt(object.entityId,'u1'))break;
 let reversedTarget=null;
 for(const object of objects)if(attempt(object.entityId,'u2')){reversedTarget=object.entityId;break;}
 assert.ok(reversedTarget,'the final prerequisite-enabled action should be discoverable');
 assert.equal(attempt(reversedTarget,'u2'),true,'same action must reverse the visible state');
}

test('C.5.3 discovers anonymous action effects from real sensor-environment interventions',()=>{
 const rep=representation(),task=make(),experience=new UnlabelledCausalExperience({representation:rep});
 for(let episode=0;episode<3;episode++)collectEpisode(task,experience,'episode-'+episode);
 const model=experience.infer();
 for(const token of ['u0','u1','u2']){
  assert.ok(model.effects.some(effect=>effect.actionTypes.includes(effect.objectType+'|'+token)),'effect schema for '+token);
 }
});

test('C.5.3 discovers prerequisite state for dependent anonymous actions',()=>{
 const rep=representation(),task=make(),experience=new UnlabelledCausalExperience({representation:rep});
 for(let episode=0;episode<3;episode++)collectEpisode(task,experience,'dependency-'+episode);
 const dependencies=experience.infer().dependencies;
 const second=dependencies.filter(item=>item.action.verb==='u1');
 const third=dependencies.filter(item=>item.action.verb==='u2');
 assert.ok(second.some(item=>item.conditions.some(condition=>condition.feature.endsWith('.s0')&&condition.value.includes(1))));
 assert.ok(third.some(item=>item.conditions.some(condition=>condition.feature.endsWith('.s1')&&condition.value.includes(1))));
});

test('C.5.3 records reversible effects without assigning semantic action names',()=>{
 const rep=representation(),task=make(),experience=new UnlabelledCausalExperience({representation:rep});
 for(let episode=0;episode<3;episode++)collectEpisode(task,experience,'reverse-'+episode);
 const effects=experience.infer().effects;
 assert.ok(effects.some(effect=>effect.from===0&&effect.to===1));
 assert.ok(effects.some(effect=>effect.from===1&&effect.to===0));
 assert.ok(experience.records.every(record=>/^r[0-9]+$/.test(record.objectType)&&/^u[0-9]+$/.test(record.verb)));
 assert.ok(!JSON.stringify(experience.records).includes('latent'));
});

test('C.5.3 frozen causal evidence restores identically and rejects new interventions',()=>{
 const rep=representation(),task=make(),experience=new UnlabelledCausalExperience({representation:rep});
 collectEpisode(task,experience,'persist-1');
 collectEpisode(task,experience,'persist-2');
 const snapshot=experience.freeze();
 const restored=UnlabelledCausalExperience.restore(snapshot,rep);
 assert.deepEqual(restored.infer(),experience.infer());
 assert.throws(()=>experience.observeIntervention({}),/frozen/);
});
