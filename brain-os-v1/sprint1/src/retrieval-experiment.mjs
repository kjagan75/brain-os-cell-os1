import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";
const mean = xs => xs.reduce((s,v)=>s+v,0)/Math.max(1,xs.length);
const distance2=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0);
const configs=[];
for(const stateWeights of [[1,1],[2,1],[1,2]]) for(const actionWeight of [0.05,0.15,0.5])
 for(const maxDistance of [0.10,0.20,0.45]) for(const bandwidth of [0.04,0.08,0.18])
  configs.push({stateWeights,actionWeight,maxDistance,bandwidth,limit:5});
function addMemoryBank(agent,seeds,steps=40){
 let count=0;
 for(const seed of seeds){const env=createEpisode(seed,environment);let obs=env.observe();
  for(let i=0;i<steps;i++){const action=ACTIONS[(i*3+seed)%ACTIONS.length],next=env.step(action);
   agent.memory.commitExperience({episode:seed,phase:"retrieval-bank",trace:{z:agent.encode(obs),action,nextZ:agent.encode(next)},snapshot:agent.snapshot()});
   obs=next;count++;
  }
 }
 return count;
}
function predictionScore(agent,seeds,config,steps=40,environment={}){
 let model=0,memory=0,retrieved=0,n=0;
 for(const seed of seeds){const env=createEpisode(seed);let obs=env.observe();
  for(let i=0;i<steps;i++){const action=ACTIONS[(i*3+seed)%ACTIONS.length],next=env.step(action),z=agent.encode(obs),target=agent.encode(next);
   const b=agent.model.predict(z,action).mean,m=agent.predictWithMemory(z,action,config);
   model+=b.reduce((s,v,j)=>s+Math.abs(v-target[j]),0)/2;
   memory+=m.mean.reduce((s,v,j)=>s+Math.abs(v-target[j]),0)/2;retrieved+=m.memoryUsed;n++;obs=next;
  }
 }
 return {modelMae:model/n,memoryMae:memory/n,retrievedPerStep:retrieved/n,transitions:n};
}
function rollout(agent,{seed,config,random=false,useMemory=true,steps=35,goalState=[0,0],dynamicsVariant="base",sensorVariant="base"}){
 const env=createEpisode(seed,{dynamicsVariant,sensorVariant}),goal=agent.encode(observeWorld(goalState,sensorVariant));
 let obs=env.observe(),initial=Math.sqrt(distance2(agent.encode(obs),goal)),changed=0,memorySteps=0;
 const rng=createRandom(seed+9871);
 for(let i=0;i<steps;i++){
  const model=agent.chooseAction(obs,goal,{useMemory:false});
  const memory=agent.chooseAction(obs,goal,{useMemory:true,memoryOptions:config});
  const action=random?ACTIONS[Math.floor(rng()*ACTIONS.length)]:(useMemory?memory.action:model.action);
  if(memory.action!==model.action)changed++;
  if(memory.memoryUsed>0)memorySteps++;
  obs=env.step(action);
 }
 return {improvement:initial-Math.sqrt(distance2(agent.encode(obs),goal)),changedActionSteps:changed,memoryActiveSteps:memorySteps};
}
function policyComparison(agent,seeds,config,{dynamicsVariant="base",sensorVariant="base"}={}){
 const rows=seeds.map(seed=>{
  const m=rollout(agent,{seed,config,dynamicsVariant,sensorVariant});
  const b=rollout(agent,{seed,config,dynamicsVariant,sensorVariant,useMemory:false});
  const r=rollout(agent,{seed,config,dynamicsVariant,sensorVariant,random:true});
  return {seed,memory:m.improvement,modelOnly:b.improvement,random:r.improvement,
   changedActionSteps:m.changedActionSteps,memoryActiveSteps:m.memoryActiveSteps,memoryDelta:m.improvement-b.improvement};
 });
 return {episodes:rows.length,stepsPerEpisode:35,meanMemory:mean(rows.map(x=>x.memory)),
  meanModelOnly:mean(rows.map(x=>x.modelOnly)),meanRandom:mean(rows.map(x=>x.random)),
  memoryWinsVsModelOnly:rows.filter(x=>x.memoryDelta>1e-12).length,
  memoryWinsVsRandom:rows.filter(x=>x.memory>x.random).length,
  episodesWithChangedActions:rows.filter(x=>x.changedActionSteps>0).length,
  changedActionSteps:rows.reduce((s,x)=>s+x.changedActionSteps,0),
  totalActionSteps:rows.length*35,memoryActiveSteps:rows.reduce((s,x)=>s+x.memoryActiveSteps,0),paired:rows};
}
export function runRetrievalExperiment(agent,{calibrationMemorySeeds=Array.from({length:8},(_,i)=>13000+i),
 calibrationQuerySeeds=Array.from({length:8},(_,i)=>13100+i),
 validationSeeds=Array.from({length:8},(_,i)=>13200+i),
 testSeeds=Array.from({length:20},(_,i)=>13300+i),
 dynamicsSeeds=Array.from({length:12},(_,i)=>13400+i),
 sensorSeeds=Array.from({length:12},(_,i)=>13500+i)}={}){
 const bankCount=addMemoryBank(agent,calibrationMemorySeeds);
 const calibration=configs.map(config=>({config,score:predictionScore(agent,calibrationQuerySeeds,config)}))
  .sort((a,b)=>a.score.memoryMae-b.score.memoryMae);
 const finalists=calibration.slice(0,12);
 const validation=finalists.map(x=>({config:x.config,score:predictionScore(agent,validationSeeds,x.config)}))
  .sort((a,b)=>a.score.memoryMae-b.score.memoryMae);
 const frozenConfig=Object.freeze({...validation[0].config,stateWeights:[...validation[0].config.stateWeights]});
 const untouchedPrediction=predictionScore(agent,testSeeds,frozenConfig);
 const untouchedPolicies=policyComparison(agent,testSeeds,frozenConfig);
 const changedDynamicsPrediction=predictionScore(agent,dynamicsSeeds,frozenConfig,40,{dynamicsVariant:"changed"});
 const changedDynamics=policyComparison(agent,dynamicsSeeds,frozenConfig,{dynamicsVariant:"changed"});
 const changedSensorPrediction=predictionScore(agent,sensorSeeds,frozenConfig,40,{sensorVariant:"alternate"});
 const changedSensors=policyComparison(agent,sensorSeeds,frozenConfig,{sensorVariant:"alternate"});
 return {protocol:{calibrationMemorySeeds,calibrationQuerySeeds,validationSeeds,testSeeds,dynamicsSeeds,sensorSeeds,
   candidateConfigurations:configs.length,validationCandidates:finalists.length,settingsFrozenBeforeFinalTest:true,testSeedsDisjoint:true,
   environmentStepsEqualAcrossPolicies:true},
  memoryBank:{insertedExperiences:bankCount,totalExperiences:agent.memory.experienceCount},
  selected:{config:frozenConfig,calibrationMae:calibration.find(x=>JSON.stringify(x.config)===JSON.stringify(frozenConfig))?.score.memoryMae,
   validationModelMae:validation[0].score.modelMae,validationMemoryMae:validation[0].score.memoryMae},
  finalPrediction:untouchedPrediction,finalPolicies:untouchedPolicies,changedDynamicsPrediction,changedDynamics,changedSensorPrediction,changedSensorMapping:changedSensors,
  limits:["Calibration memory, calibration queries, validation and final test use disjoint seed ranges.",
   "Policy budgets are equal in environment interactions and episode length; random uses the same episode length.",
   "Changed dynamics and sensor mappings are synthetic stress tests, not real-world transfer."]};
}