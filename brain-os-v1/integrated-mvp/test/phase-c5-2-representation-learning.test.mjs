import test from 'node:test';
import assert from 'node:assert/strict';
import { createUnlabelledSensorTask, scoreUnlabelledSensorTask } from '../src/unlabelled-sensor-environment.mjs';
import { ExperienceRepresentationLearner, normalizeSensorFeatures } from '../src/experience-representation-learner.mjs';

const program={rules:[
 {archetype:0,actionToken:'u0',fact:'f0',requires:[],effectChannel:0},
 {archetype:1,actionToken:'u1',fact:'f1',requires:['f0'],effectChannel:1},
 {archetype:2,actionToken:'u2',fact:'f2',requires:['f1'],effectChannel:2}
]};
const make=(seed)=>createUnlabelledSensorTask({seed,program,noise:0.025});
const train=(seeds)=>{const learner=new ExperienceRepresentationLearner({distanceThreshold:0.55,minClusterSupport:2});for(const seed of seeds)learner.observe(make(seed).observe());return learner;};

test('C.5.2 learns three stable internal clusters from anonymous experience only',()=>{
 const learner=train([101,102,103,104]);
 assert.equal(learner.stats.clusterCount,3);
 assert.equal(learner.stats.observations,48);
 assert.ok(learner.stats.clusterSupports.every(n=>n>=8));
});

test('C.5.2 representation transfers across held-out nuisance transformations',()=>{
 const learner=train([111,112,113,114]);
 const mapping=new Map(),counts=new Map();
 let correct=0,total=0;
 for(const seed of [211,212,213,214,215]){
  const task=make(seed),observation=task.observe(),truth=scoreUnlabelledSensorTask(task);
  for(const object of observation.objects){
   const prediction=learner.predict(object.features);
   assert.equal(prediction.abstain,false);
   const latent=truth.entityArchetypes[object.entityId];
   if(!mapping.has(prediction.clusterId))mapping.set(prediction.clusterId,new Map());
   const bucket=mapping.get(prediction.clusterId);bucket.set(latent,(bucket.get(latent)||0)+1);
   total++;
  }
 }
 for(const taskMap of mapping.values())for(const [latent,n] of taskMap)counts.set(latent,(counts.get(latent)||0)+n);
 for(const seed of [221,222,223]){
  const task=make(seed),truth=scoreUnlabelledSensorTask(task);
  for(const object of task.observe().objects){
   const prediction=learner.predict(object.features);
   const bucket=mapping.get(prediction.clusterId);
   const majority=[...bucket.entries()].sort((a,b)=>b[1]-a[1])[0][0];
   if(majority===truth.entityArchetypes[object.entityId])correct++;
  }
 }
 assert.equal(correct,36);
});

test('C.5.2 normalisation removes common gain and offset nuisance',()=>{
 const base=[0.8,0.1,0.7,0.2,0.9,0.3,0.6,0.4];
 const shifted=base.map(x=>x*1.7+0.12);
 const a=normalizeSensorFeatures(base),b=normalizeSensorFeatures(shifted);
 assert.ok(Math.max(...a.map((x,i)=>Math.abs(x-b[i])))<1e-10);
});

test('C.5.2 duplicate observations do not inflate support and frozen model rejects writes',()=>{
 const task=make(301),learner=new ExperienceRepresentationLearner();
 const first=learner.observe(task.observe());
 const second=learner.observe(task.observe());
 assert.equal(first.added,12);
 assert.equal(second.added,0);
 const frozen=learner.freeze(),restored=ExperienceRepresentationLearner.restore(frozen);
 assert.equal(restored.hash(),learner.hash());
 assert.throws(()=>learner.observe(make(302).observe()),/frozen/);
});

test('C.5.2 unsupported or degenerate sensor vectors cause safe abstention',()=>{
 const learner=train([401,402,403,404]);
 assert.equal(learner.predict([0,0,0,0,0,0,0,0]).abstain,true);
 assert.equal(learner.predict([1,1]).abstain,true);
});
