import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {E2E4Agent} from './agent.mjs';
import {LinearDynamics} from './dynamics.mjs';
import {ACTION_SET,collectTransitions,createGoal,createWorld,makeRandom,SENSOR_COUNT} from './world.mjs';
const mean=values=>values.reduce((s,v)=>s+v,0)/values.length;
const median=values=>{const a=values.slice().sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
function interval(values){const m=mean(values),sd=Math.sqrt(values.reduce((s,v)=>s+(v-m)**2,0)/Math.max(1,values.length-1));return{mean:m,ci95:[m-1.96*sd/Math.sqrt(values.length),m+1.96*sd/Math.sqrt(values.length)]};}
function mae(rows,predict){let total=0,count=0;for(const row of rows){const p=predict(row);for(let i=0;i<row.y.length;i++){total+=Math.abs(p[i]-row.y[i]);count++;}}return total/count;}
function distance(a,b){return Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0));}
function runSeed(seed){
 const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e4-')),db=join(dir,'memory.sqlite');
 try{
  const training=collectTransitions({seed:seed*31+1,steps:700});
  const heldOut=collectTransitions({seed:seed*31+2,steps:300});
  const agent=new E2E4Agent(db);agent.fit(training);
  const discoveredMae=mae(heldOut,row=>agent.predictNextObservation(row.x,row.action));
  const persistenceMae=mae(heldOut,row=>row.x);
  const raw=new LinearDynamics(SENSOR_COUNT,2,{rate:.35});
  for(let epoch=0;epoch<16;epoch++)for(const row of training)raw.learn(row.x,row.action,row.y);
  const rawMae=mae(heldOut,row=>raw.predict(row.x,row.action));
  const goal=createGoal({seed:seed*31+3,action:[1,-1],settleSteps:100});
  const initial=[-.35,.25,-.30],planned=createWorld({seed:seed*31+4,initialState:initial});
  const random=createWorld({seed:seed*31+4,initialState:initial}),randomAction=makeRandom(seed*31+5);
  const initialDistance=distance(initial,goal.evaluationState);
  for(let step=0;step<30;step++){
   const transition=planned.step(agent.chooseAction(planned.currentObservation(),goal.observation,ACTION_SET));
   agent.learn(transition);
   random.step([randomAction()*2-1,randomAction()*2-1]);
  }
  const plannedDistance=distance(planned.evaluationState(),goal.evaluationState);
  const randomDistance=distance(random.evaluationState(),goal.evaluationState);
  const result={seed,discoveredComponents:agent.pca.componentCount,explainedVariance:agent.pca.explainedVariance,discoveredMae,persistenceMae,rawLinearMae:rawMae,discoveredParameters:agent.model.parameterCount,rawLinearParameters:raw.parameterCount,initialGoalDistance:initialDistance,plannedGoalDistance:plannedDistance,randomGoalDistance:randomDistance,goalDistanceReduction:1-plannedDistance/initialDistance,randomDistanceReduction:1-randomDistance/initialDistance,updatesAfterPlanning:agent.model.updates,persistedExperiences:agent.memory.experienceCount};
  agent.close();return result;
 }finally{rmSync(dir,{recursive:true,force:true});}
}
export function runE2E4Benchmark(seedCount=20){
 const perSeed=Array.from({length:seedCount},(_,i)=>runSeed(i+1));
 return{
  experiment:'E2E-4 self-discovering multi-variable world model',
  protocol:{seeds:seedCount,trainingTransitions:700,heldOutTransitions:300,planningSteps:30,sensorChannels:SENSOR_COUNT,hiddenStateDimension:3,actionDimension:2,representation:'unsupervised PCA fit only on training observations; component count selected by 99.5% explained-variance target',dynamics:'online normalized-LMS multi-output linear model trained on training transitions; no supplied hidden state or transition coefficients',planning:'one-step receding-horizon choice over nine bounded actions; online learning continues after each observed outcome',controls:'persistence and raw-sensor multi-output linear predictor; random-action goal control',heldOut:'independent seeded trajectory; never used for PCA, fitting or action selection'},
  perSeed,
  summary:{discoveredMae:interval(perSeed.map(x=>x.discoveredMae)),persistenceMae:interval(perSeed.map(x=>x.persistenceMae)),rawLinearMae:interval(perSeed.map(x=>x.rawLinearMae)),explainedVariance:interval(perSeed.map(x=>x.explainedVariance)),goalDistanceReduction:interval(perSeed.map(x=>x.goalDistanceReduction)),randomDistanceReduction:interval(perSeed.map(x=>x.randomDistanceReduction)),discoveredComponents:interval(perSeed.map(x=>x.discoveredComponents)),discoveredParameters:interval(perSeed.map(x=>x.discoveredParameters)),rawLinearParameters:interval(perSeed.map(x=>x.rawLinearParameters))},
  acceptance:{threeComponentDiscovery:perSeed.filter(x=>x.discoveredComponents===3).length>=Math.ceil(seedCount*.9),predictionBeatsPersistence:perSeed.filter(x=>x.discoveredMae<x.persistenceMae).length>=Math.ceil(seedCount*.9),competitivePrediction:mean(perSeed.map(x=>x.discoveredMae))<=1.25*mean(perSeed.map(x=>x.rawLinearMae)),goalBeatsRandom:median(perSeed.map(x=>x.goalDistanceReduction))>0&&median(perSeed.map(x=>x.goalDistanceReduction))>median(perSeed.map(x=>x.randomDistanceReduction)),counts:{threeComponents:perSeed.filter(x=>x.discoveredComponents===3).length,beatsPersistence:perSeed.filter(x=>x.discoveredMae<x.persistenceMae).length},medianGoalReduction:median(perSeed.map(x=>x.goalDistanceReduction)),medianRandomReduction:median(perSeed.map(x=>x.randomDistanceReduction))}
 };
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runE2E4Benchmark(Number(process.env.SEEDS||20)),null,2));
