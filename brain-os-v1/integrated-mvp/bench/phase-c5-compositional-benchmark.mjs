import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createUnlabelledSensorTask, SENSOR_TOPOLOGIES, scoreUnlabelledSensorTask } from '../src/unlabelled-sensor-environment.mjs';
import { ExperienceRepresentationLearner } from '../src/experience-representation-learner.mjs';
import { UnlabelledCausalExperience } from '../src/unlabelled-causal-experience.mjs';
import { UnlabelledCompositionalPlanner } from '../src/unlabelled-compositional-planner.mjs';

const program={rules:[
 {archetype:0,actionToken:'u0',fact:'f0',requires:[],effectChannel:0},
 {archetype:1,actionToken:'u1',fact:'f1',requires:['f0'],effectChannel:1},
 {archetype:2,actionToken:'u2',fact:'f2',requires:['f1'],effectChannel:2}
]};
const make=(seed,topology)=>createUnlabelledSensorTask({seed,program,topology,noise:0.025});
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function rng(seed){let state=seed>>>0;return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};}
function shuffle(items,random){const out=[...items];for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
function mean(values){return values.reduce((a,b)=>a+b,0)/values.length;}
function bootstrap(values,seed=919,replicates=10000){const random=rng(seed),samples=[];for(let i=0;i<replicates;i++){let sum=0;for(let j=0;j<values.length;j++)sum+=values[Math.floor(random()*values.length)];samples.push(sum/values.length);}samples.sort((a,b)=>a-b);return{lower:samples[Math.floor(replicates*.025)],upper:samples[Math.floor(replicates*.975)],replicates};}
function randomPolicy(task,seed,budget=12){
 let observation=task.observe(),actions=0,success=false;
 const pairs=shuffle(observation.objects.flatMap(object=>['u0','u1','u2'].map(actionToken=>({entityId:object.entityId,actionToken}))),rng(seed));
 for(const action of pairs.slice(0,budget)){const result=task.step(action);observation=result.observation;actions++;if(result.goalReached){success=true;break;}}
 return{success,actions};
}
function collect(task,experience,episodeId){
 task.reset();const objects=task.observe().objects;
 const attempt=(entityId,actionToken)=>{const before=task.observe(),result=task.step({entityId,actionToken});experience.observeIntervention({beforeObservation:before,action:{entityId,actionToken},result,episodeId});return result.changed;};
 for(const token of ['u1','u2'])for(const object of objects)attempt(object.entityId,token);
 for(const object of objects)if(attempt(object.entityId,'u0'))break;
 for(const object of objects)attempt(object.entityId,'u2');
 for(const object of objects)if(attempt(object.entityId,'u1'))break;
 for(const object of objects)if(attempt(object.entityId,'u2'))break;
}
const started=performance.now(),memoryBefore=process.memoryUsage();
const representation=new ExperienceRepresentationLearner({distanceThreshold:0.55,minClusterSupport:2});
const trainingTopologies=SENSOR_TOPOLOGIES;
for(let i=0;i<4;i++)representation.observe(make(501+i,trainingTopologies[i]).observe());
representation.freeze();
const causalTask=make(520,'branch'),causalExperience=new UnlabelledCausalExperience({representation});
for(let episode=0;episode<3;episode++)collect(causalTask,causalExperience,'train-'+episode);
const causalSnapshot=causalExperience.freeze(),causalModel=causalExperience.infer();
const planner=new UnlabelledCompositionalPlanner({representation,causalModel});
const representationHash=representation.hash(),causalHash=digest(causalModel);
const modelBytes=Buffer.byteLength(JSON.stringify({representation:representation.snapshot(),causalModel}));
const evidenceBytes=Buffer.byteLength(JSON.stringify(causalSnapshot.records));
const heldout=[];
for(let i=0;i<80;i++){
 const seed=6000+i,topology=SENSOR_TOPOLOGIES[i%SENSOR_TOPOLOGIES.length];
 const learnedTask=make(seed,topology),learned=planner.execute(learnedTask,{budget:12});
 const coldTask=make(seed,topology),cold=randomPolicy(coldTask,seed+70000,12);
 const truth=scoreUnlabelledSensorTask(learnedTask);
 heldout.push({seed,topology,learnedSuccess:learned.success,learnedActions:learned.actions,coldSuccess:cold.success,coldActions:cold.actions,truthProgramHash:truth.programHash,allFactsObserved:truth.discoveredFacts.length===3});
}
const learnedSuccess=heldout.filter(x=>x.learnedSuccess).length,coldSuccess=heldout.filter(x=>x.coldSuccess).length;
const successDiff=heldout.map(x=>Number(x.learnedSuccess)-Number(x.coldSuccess));
const actionDiff=heldout.map(x=>x.learnedActions-x.coldActions);
const after=process.memoryUsage();
const report={
 schemaVersion:1,stage:'C.5.5',seedPartition:{representationTraining:[501,502,503,504],causalTraining:[520],heldoutStart:6000,heldoutCount:80,overlap:false},
 environment:{topologies:SENSOR_TOPOLOGIES,objectCategoriesSuppliedToLearner:false,actionSemanticsSuppliedToLearner:false,rawPixels:false,syntheticNumericSensors:true},
 budget:{maximumActionsPerPolicyPerTask:12,pairedSameSeeds:true},
 policies:{
  learned:{successes:learnedSuccess,total:80,successRate:learnedSuccess/80,meanActions:mean(heldout.map(x=>x.learnedActions))},
  randomColdStart:{successes:coldSuccess,total:80,successRate:coldSuccess/80,meanActions:mean(heldout.map(x=>x.coldActions))}
 },
 paired:{successRateDifference:mean(successDiff),successRateDifference95CI:bootstrap(successDiff),actionDifference:mean(actionDiff),actionDifference95CI:bootstrap(actionDiff,929)},
 integrity:{allHeldoutProgramHashesMatch:heldout.every(x=>x.truthProgramHash===heldout[0].truthProgramHash),allFactsObservedForLearnedSuccess:heldout.filter(x=>x.learnedSuccess).every(x=>x.allFactsObserved),representationHashBefore:representationHash,representationHashAfter:representation.hash(),causalModelHashBefore:causalHash,causalModelHashAfter:digest(causalModel),frozenRepresentation:representation.stats.frozen,frozenCausalEvidence:causalSnapshot.schemaVersion===1},
 resources:{elapsedMilliseconds:performance.now()-started,heapUsedBefore:memoryBefore.heapUsed,heapUsedAfter:after.heapUsed,rssBefore:memoryBefore.rss,rssAfter:after.rss,modelBytes,evidenceBytes,evidenceRecords:causalSnapshot.records.length},
 rows:heldout
};
if(!report.integrity.allHeldoutProgramHashesMatch||!report.integrity.allFactsObservedForLearnedSuccess||representationHash!==representation.hash()||causalHash!==digest(causalModel))throw new Error('C.5.5 integrity assertion failed');
if(learnedSuccess!==80)throw new Error('Learned planner did not solve every held-out task');
const output=JSON.stringify(report,null,2);
if(process.argv[2])writeFileSync(process.argv[2],output+'\n');
console.log(output);
