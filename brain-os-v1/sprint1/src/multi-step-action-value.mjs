import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";

const mean = xs => xs.reduce((s,v)=>s+v,0)/Math.max(1,xs.length);
const d2 = (a,b) => a.reduce((s,v,i)=>s+(v-b[i])**2,0);
const quantile = (xs,p) => { if(!xs.length) return 2; const a=[...xs].sort((x,y)=>x-y); return a[Math.min(a.length-1,Math.ceil(p*a.length)-1)]; };
const avg = xs => mean(xs);

export function collectMultiStepValueExperience(agent,{
  seeds,steps=80,horizon=6,gamma=0.85,goalState=[0,0],
  dynamicsVariant="base",sensorVariant="base"
}={}) {
  const goal=agent.encode(observeWorld(goalState,sensorVariant)), rows=[];
  for(const seed of seeds){
    const env=createEpisode(seed,{dynamicsVariant,sensorVariant}),rng=createRandom(seed^0x61c88647);
    const states=[],actions=[],rewards=[];
    let observation=env.observe();
    for(let t=0;t<steps;t++){
      const z=agent.encode(observation),action=ACTIONS[Math.floor(rng()*ACTIONS.length)];
      const before=Math.sqrt(d2(z,goal));
      observation=env.step(action);
      const after=agent.encode(observation);
      states.push(z);actions.push(action);rewards.push(before-Math.sqrt(d2(after,goal)));
    }
    for(let t=0;t<steps;t++){
      let value=0,discount=1;
      for(let k=0;k<horizon&&t+k<steps;k++){value+=discount*rewards[t+k];discount*=gamma;}
      rows.push({z:states[t],action:actions[t],value,seed,step:t,horizon:Math.min(horizon,steps-t)});
    }
  }
  return rows;
}

// Local action-value regression: exact discrete action conditioning, local state
// neighbours, effective sample size, residual dispersion and explicit support.
export class MultiStepActionValueModel {
  constructor(rows,{stateBandwidth=0.22,limit=48,maxNormalizedDistance=3.0,minEffectiveSupport=3}={}){
    if(!Array.isArray(rows)||rows.length<30) throw new Error("multi-step value model requires at least 30 observed returns");
    this.rows=rows.map(r=>({z:[...r.z],action:r.action,value:r.value}));
    this.byAction=new Map();
    for(const r of this.rows){if(!this.byAction.has(r.action))this.byAction.set(r.action,[]);this.byAction.get(r.action).push(r);}
    this.stateBandwidth=stateBandwidth;this.limit=limit;this.maxNormalizedDistance=maxNormalizedDistance;this.minEffectiveSupport=minEffectiveSupport;
  }
  estimate(z,action){
    const all=this.byAction.get(action)??[];
    const nearest=all.map(r=>{const normalized=Math.sqrt(d2(z,r.z))/this.stateBandwidth;return {...r,normalized,weight:Math.exp(-0.5*normalized**2)};})
      .sort((a,b)=>a.normalized-b.normalized).slice(0,this.limit);
    const local=nearest.filter(r=>r.normalized<=this.maxNormalizedDistance);
    if(!local.length)return {supported:false,mean:0,standardError:Infinity,effectiveSupport:0,nearestNormalizedDistance:nearest[0]?.normalized??Infinity,samples:0,actionSamples:all.length};
    const sw=local.reduce((s,r)=>s+r.weight,0),sw2=local.reduce((s,r)=>s+r.weight**2,0);
    const nEff=sw2?sw**2/sw2:0,mu=local.reduce((s,r)=>s+r.weight*r.value,0)/sw;
    const variance=local.reduce((s,r)=>s+r.weight*(r.value-mu)**2,0)/sw;
    const se=Math.sqrt(variance/Math.max(1,nEff)+0.0004/Math.max(1,nEff)+0.0001*local[0].normalized**2);
    return {supported:nEff>=this.minEffectiveSupport,mean:mu,standardError:se,effectiveSupport:nEff,
      nearestNormalizedDistance:local[0].normalized,samples:local.length,actionSamples:all.length};
  }
  diagnostics(){
    const actions={};
    for(const a of ACTIONS){const n=this.byAction.get(a)??[];actions[a]={samples:n.length,uniqueSeeds:new Set(n.map(x=>x.seed)).size};}
    return {totalSamples:this.rows.length,actions,stateBandwidth:this.stateBandwidth,limit:this.limit,
      maxNormalizedDistance:this.maxNormalizedDistance,minEffectiveSupport:this.minEffectiveSupport};
  }
}

function calibrateMultiplier(model,rows,targetCoverage=0.9){
  const ratios=[],supported=[];
  for(const r of rows){
    const e=model.estimate(r.z,r.action);
    if(!e.supported||!Number.isFinite(e.standardError))continue;
    ratios.push(Math.abs(r.value-e.mean)/Math.max(e.standardError,0.01));
    supported.push({error:Math.abs(r.value-e.mean),se:e.standardError});
  }
  const multiplier=quantile(ratios,targetCoverage);
  const covered=supported.filter(x=>x.error<=multiplier*Math.max(x.se,0.01)).length;
  return {multiplier,targetCoverage,empiricalCoverage:supported.length?covered/supported.length:0,
    supportedCalibrationSamples:supported.length,totalCalibrationSamples:rows.length,
    supportRate:supported.length/Math.max(1,rows.length)};
}

function runPolicy(agent,seeds,model,{mode,calibrationMultiplier=2,steps=35,goalState=[0,0],
  dynamicsVariant="base",sensorVariant="base",memoryOptions={stateWeights:[1,1],actionWeight:0.05,maxDistance:0.45,bandwidth:0.08,limit:5}}={}){
  const goal=agent.encode(observeWorld(goalState,sensorVariant));
  const paired=seeds.map(seed=>{
    const env=createEpisode(seed,{dynamicsVariant,sensorVariant}),rng=createRandom(seed+9871);
    let obs=env.observe(),initial=Math.sqrt(d2(agent.encode(obs),goal)),proposed=0,accepted=0,unsupported=0,lowValue=0;
    for(let t=0;t<steps;t++){
      let action;
      if(mode==="random")action=ACTIONS[Math.floor(rng()*ACTIONS.length)];
      else if(mode==="model")action=agent.chooseAction(obs,goal,{useMemory:false}).action;
      else if(mode==="ungated")action=agent.chooseAction(obs,goal,{useMemory:true,memoryOptions}).action;
      else {
        const base=agent.chooseAction(obs,goal,{useMemory:false}),mem=agent.chooseAction(obs,goal,{useMemory:true,memoryOptions});
        action=base.action;
        if(mem.action!==base.action){
          proposed++;
          const eb=model.estimate(agent.encode(obs),base.action),em=model.estimate(agent.encode(obs),mem.action);
          if(!eb.supported||!em.supported)unsupported++;
          else if((em.mean-eb.mean)-calibrationMultiplier*(em.standardError+eb.standardError)>0){action=mem.action;accepted++;}
          else lowValue++;
        }
      }
      obs=env.step(action);
    }
    return {seed,improvement:initial-Math.sqrt(d2(agent.encode(obs),goal)),proposed,accepted,unsupported,lowValue};
  });
  return {mode,episodes:paired.length,stepsPerEpisode:steps,meanImprovement:avg(paired.map(x=>x.improvement)),
    totalProposed:paired.reduce((s,x)=>s+x.proposed,0),totalAccepted:paired.reduce((s,x)=>s+x.accepted,0),
    totalUnsupported:paired.reduce((s,x)=>s+x.unsupported,0),totalLowValue:paired.reduce((s,x)=>s+x.lowValue,0),paired};
}
const delta=(a,b)=>a.paired.map((r,i)=>r.improvement-b.paired[i].improvement);
const summarize=xs=>{const m=avg(xs),v=xs.reduce((s,x)=>s+(x-m)**2,0)/Math.max(1,xs.length-1),se=Math.sqrt(v/Math.max(1,xs.length));return {mean:m,standardError:se,interval95:[m-1.96*se,m+1.96*se]};};

export function runMultiStepActionValueExperiment(agent,{
  trainSeeds=Array.from({length:24},(_,i)=>14600+i),
  uncertaintyCalibrationSeeds=Array.from({length:12},(_,i)=>14700+i),
  validationSeeds=Array.from({length:12},(_,i)=>14800+i),
  testSeeds=Array.from({length:30},(_,i)=>14900+i),
  changedDynamicsSeeds=Array.from({length:16},(_,i)=>15000+i),
  alternateSensorSeeds=Array.from({length:16},(_,i)=>15100+i),
  steps=80,horizon=6,gamma=0.85,confidenceCoverage=0.9
}={}){
  const train=collectMultiStepValueExperience(agent,{seeds:trainSeeds,steps,horizon,gamma});
  const model=new MultiStepActionValueModel(train);
  const calibrationRows=collectMultiStepValueExperience(agent,{seeds:uncertaintyCalibrationSeeds,steps,horizon,gamma});
  const uncertainty=calibrateMultiplier(model,calibrationRows,confidenceCoverage);
  const candidates=[2,3,4].map(minEffectiveSupport=>{
    const candidate=new MultiStepActionValueModel(train,{minEffectiveSupport});
    const v=runPolicy(agent,validationSeeds,candidate,{mode:"gated",calibrationMultiplier:uncertainty.multiplier});
    return {minEffectiveSupport,meanImprovement:v.meanImprovement,accepted:v.totalAccepted,unsupported:v.totalUnsupported};
  });
  candidates.sort((a,b)=>b.meanImprovement-a.meanImprovement);
  const selected=candidates[0],frozen=new MultiStepActionValueModel(train,{minEffectiveSupport:selected.minEffectiveSupport});
  const evaluate=(seeds,extra={})=>{
    const opts={calibrationMultiplier:uncertainty.multiplier,...extra};
    return {
      gated:runPolicy(agent,seeds,frozen,{mode:"gated",...opts}),
      modelOnly:runPolicy(agent,seeds,frozen,{mode:"model",...opts}),
      ungatedMemory:runPolicy(agent,seeds,frozen,{mode:"ungated",...opts}),
      random:runPolicy(agent,seeds,frozen,{mode:"random",...opts})
    };
  };
  const test=evaluate(testSeeds),changed=evaluate(changedDynamicsSeeds,{dynamicsVariant:"changed"}),
    alternate=evaluate(alternateSensorSeeds,{sensorVariant:"alternate"});
  const vsModel=summarize(delta(test.gated,test.modelOnly)),vsRandom=summarize(delta(test.gated,test.random));
  const changedDelta=summarize(delta(changed.gated,changed.modelOnly)),alternateDelta=summarize(delta(alternate.gated,alternate.modelOnly));
  const all=[trainSeeds,uncertaintyCalibrationSeeds,validationSeeds,testSeeds,changedDynamicsSeeds,alternateSensorSeeds].flat();
  const disjoint=new Set(all).size===all.length;
  const stressNonRegression=changedDelta.interval95[0]>=-0.02&&alternateDelta.interval95[0]>=-0.02;
  return {
    protocol:{trainSeeds,uncertaintyCalibrationSeeds,validationSeeds,testSeeds,changedDynamicsSeeds,alternateSensorSeeds,
      seedSplitsDisjoint:disjoint,frozenBeforeTest:true,equalActionBudgets:true,steps,horizon,gamma,
      target:"discounted cumulative goal-distance reduction over the next H transitions; first action conditioned, subsequent actions exploratory",
      uncertaintyCalibration:"held-out absolute standardized residual quantile; calibration seeds disjoint from value-model training and policy tests"},
    model:frozen.diagnostics(),uncertaintyCalibration:uncertainty,selection:{selected,candidates},
    test,changedDynamics:changed,alternateSensors:alternate,
    pairedEvidence:{gatedVsModelOnly:vsModel,gatedVsRandom:vsRandom,changedVsModelOnly:changedDelta,alternateVsModelOnly:alternateDelta},
    acceptance:{meaningfulSameDynamicsGain:vsModel.interval95[0]>0.01,beatsRandom:vsRandom.interval95[0]>0,
      nonzeroMemoryUse:test.gated.totalAccepted>0,changedDynamicsNonRegression:changedDelta.interval95[0]>=-0.02,
      alternateSensorNonRegression:alternateDelta.interval95[0]>=-0.02,stressNonRegression,gatePass:vsModel.interval95[0]>0.01&&vsRandom.interval95[0]>0&&test.gated.totalAccepted>0&&stressNonRegression},
    diagnosis:{trainActionCounts:Object.fromEntries(ACTIONS.map(a=>[a,train.filter(r=>r.action===a).length])),
      calibrationSupportRate:uncertainty.supportRate,calibrationCoverage:uncertainty.empiricalCoverage,
      interpretation:"A negative estimated advantage is counted separately from unsupported state-action coverage; interval multiplier is calibrated on independent held-out action outcomes."},
    limitations:["Synthetic environment only; no real-world validity is implied.","Multi-step return follows an exploratory continuation policy; it is not an optimal long-horizon value function.","Intervals are approximate paired summaries; independent replication is required."]};
}
