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
    this.rows=rows.map(r=>({z:[...r.z],action:r.action,value:r.value,seed:r.seed,step:r.step,horizon:r.horizon}));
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
    for(const a of ACTIONS){
      const n=this.byAction.get(a)??[];
      const sorted=n.map(r=>r.z).sort((x,y)=>x[0]-y[0]);
      const nearest=n.map((r,i)=>Math.min(...n.filter((_,j)=>i!==j).map(q=>Math.sqrt(d2(r.z,q.z))),Infinity)).sort((x,y)=>x-y);
      const q=p=>nearest.length?nearest[Math.min(nearest.length-1,Math.floor(p*(nearest.length-1)))]:null;
      actions[a]={samples:n.length,uniqueSeeds:new Set(n.map(x=>x.seed).filter(x=>x!==undefined)).size,
        latentBounds:n.length?[[Math.min(...n.map(x=>x.z[0])),Math.max(...n.map(x=>x.z[0]))],
          [Math.min(...n.map(x=>x.z[1])),Math.max(...n.map(x=>x.z[1]))]]:null,
        nearestNeighbourDistance:{p50:q(0.5),p90:q(0.9),p99:q(0.99)}};
    }
    return {totalSamples:this.rows.length,uniqueTrainingSeeds:new Set(this.rows.map(x=>x.seed).filter(x=>x!==undefined)).size,
      actions,stateBandwidth:this.stateBandwidth,limit:this.limit,maxNormalizedDistance:this.maxNormalizedDistance,
      minEffectiveSupport:this.minEffectiveSupport};
  }
}

function solveLinear(matrix,vector){
  const n=vector.length,a=matrix.map((row,i)=>[...row,vector[i]]);
  for(let col=0;col<n;col++){
    let pivot=col;for(let r=col+1;r<n;r++)if(Math.abs(a[r][col])>Math.abs(a[pivot][col]))pivot=r;
    if(Math.abs(a[pivot][col])<1e-10)throw new Error("singular ridge system");
    [a[col],a[pivot]]=[a[pivot],a[col]];
    const div=a[col][col];for(let j=col;j<=n;j++)a[col][j]/=div;
    for(let r=0;r<n;r++)if(r!==col){const factor=a[r][col];for(let j=col;j<=n;j++)a[r][j]-=factor*a[col][j];}
  }
  return a.map(row=>row[n]);
}
function invertMatrix(matrix){
  const n=matrix.length,cols=[];
  for(let j=0;j<n;j++){const e=Array(n).fill(0);e[j]=1;cols.push(solveLinear(matrix,e));}
  return matrix.map((_,i)=>cols.map(col=>col[i]));
}
const valueFeatures=z=>[1,z[0],z[1],z[0]*z[0],z[1]*z[1],z[0]*z[1]];
const quadratic=(x,m)=>x.reduce((s,v,i)=>s+v*m[i],0);

export class RidgeActionValueModel{
  constructor(rows,{ridge=0.05,minActionSamples=20,maxNormalizedDistance=3.0,stateBandwidth=0.22}={}){
    if(!Array.isArray(rows)||rows.length<30)throw new Error("ridge value model requires at least 30 observed returns");
    this.rows=rows.map(r=>({z:[...r.z],action:r.action,value:r.value,seed:r.seed}));
    this.ridge=ridge;this.minActionSamples=minActionSamples;this.maxNormalizedDistance=maxNormalizedDistance;this.stateBandwidth=stateBandwidth;
    this.byAction=new Map();this.fits=new Map();
    for(const a of ACTIONS){
      const group=this.rows.filter(r=>r.action===a);this.byAction.set(a,group);
      if(group.length<6)continue;
      const p=6,xtx=Array.from({length:p},()=>Array(p).fill(0)),xty=Array(p).fill(0);
      for(const r of group){const x=valueFeatures(r.z);for(let i=0;i<p;i++){xty[i]+=x[i]*r.value;for(let j=0;j<p;j++)xtx[i][j]+=x[i]*x[j];}}
      for(let i=1;i<p;i++)xtx[i][i]+=ridge;
      const inverse=invertMatrix(xtx),beta=solveLinear(xtx,xty);
      const residuals=group.map(r=>r.value-quadratic(valueFeatures(r.z),beta));
      const sigma2=Math.max(1e-6,residuals.reduce((s,e)=>s+e*e,0)/Math.max(1,group.length-p));
      this.fits.set(a,{beta,inverse,sigma2});
    }
  }
  estimate(z,action){
    const group=this.byAction.get(action)??[],fit=this.fits.get(action);
    if(!fit||group.length<this.minActionSamples)return {supported:false,mean:0,standardError:Infinity,effectiveSupport:0,nearestNormalizedDistance:Infinity,samples:group.length,actionSamples:group.length};
    const nearest=Math.min(...group.map(r=>Math.sqrt(d2(z,r.z))))/this.stateBandwidth;
    if(nearest>this.maxNormalizedDistance)return {supported:false,mean:0,standardError:Infinity,effectiveSupport:0,nearestNormalizedDistance:nearest,samples:0,actionSamples:group.length};
    const x=valueFeatures(z),leverage=Math.max(0,quadratic(x,fit.inverse.map(row=>row.reduce((s,v,j)=>s+v*x[j],0))));
    const se=Math.sqrt(fit.sigma2*Math.max(1e-8,leverage));
    return {supported:true,mean:quadratic(x,fit.beta),standardError:se,effectiveSupport:group.length,
      nearestNormalizedDistance:nearest,samples:group.length,actionSamples:group.length};
  }
  diagnostics(){
    const actions={};for(const a of ACTIONS){const g=this.byAction.get(a)??[];
      actions[a]={samples:g.length,uniqueSeeds:new Set(g.map(r=>r.seed).filter(x=>x!==undefined)).size,
        latentBounds:g.length?[[Math.min(...g.map(r=>r.z[0])),Math.max(...g.map(r=>r.z[0]))],
          [Math.min(...g.map(r=>r.z[1])),Math.max(...g.map(r=>r.z[1]))]]:null};}
    return {type:"quadratic-ridge-per-discrete-action",ridge:this.ridge,totalSamples:this.rows.length,
      uniqueTrainingSeeds:new Set(this.rows.map(r=>r.seed).filter(x=>x!==undefined)).size,actions};
  }
}
function predictionQuality(model,rows){
  const errors=[],byAction={};
  for(const r of rows){const e=model.estimate(r.z,r.action);if(!e.supported)continue;
    const abs=Math.abs(r.value-e.mean);errors.push({abs,se:e.standardError});
    (byAction[r.action]??=[]).push(abs);
  }
  const mae=errors.length?mean(errors.map(x=>x.abs)):Infinity;
  return {mae,supported:errors.length,total:rows.length,supportRate:errors.length/Math.max(1,rows.length),
    perAction:Object.fromEntries(ACTIONS.map(a=>[a,{samples:(byAction[a]??[]).length,mae:(byAction[a]?.length?mean(byAction[a]):null)}]))};
}

function calibrateMultiplier(model,rows,targetCoverage=0.9){
  const ratios=[],supported=[];
  for(const r of rows){
    const e=model.estimate(r.z,r.action);
    if(!e.supported||!Number.isFinite(e.standardError))continue;
    ratios.push(Math.abs(r.value-e.mean)/Math.max(e.standardError,1e-8));
    supported.push({error:Math.abs(r.value-e.mean),se:e.standardError});
  }
  const multiplier=quantile(ratios,targetCoverage);
  const covered=supported.filter(x=>x.error<=multiplier*Math.max(x.se,1e-8)).length;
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
      else if(mode==="ungated"){const base=agent.chooseAction(obs,goal,{useMemory:false}),mem=agent.chooseAction(obs,goal,{useMemory:true,memoryOptions});if(mem.action!==base.action){proposed++;accepted++;}action=mem.action;}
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
  modelSelectionSeeds=Array.from({length:12},(_,i)=>14700+i),
  uncertaintyCalibrationSeeds=Array.from({length:12},(_,i)=>14800+i),
  validationSeeds=Array.from({length:12},(_,i)=>14900+i),
  testSeeds=Array.from({length:30},(_,i)=>15000+i),
  changedDynamicsSeeds=Array.from({length:16},(_,i)=>15100+i),
  alternateSensorSeeds=Array.from({length:16},(_,i)=>15200+i),
  steps=80,horizon=6,gamma=0.85,confidenceCoverage=0.9
}={}){
  const train=collectMultiStepValueExperience(agent,{seeds:trainSeeds,steps,horizon,gamma});
  const selectionRows=collectMultiStepValueExperience(agent,{seeds:modelSelectionSeeds,steps,horizon,gamma});
  const calibrationRows=collectMultiStepValueExperience(agent,{seeds:uncertaintyCalibrationSeeds,steps,horizon,gamma});
  const kernel=new MultiStepActionValueModel(train);
  const ridge=new RidgeActionValueModel(train);
  const comparison=[
    {name:"local-kernel",model:kernel,quality:predictionQuality(kernel,selectionRows)},
    {name:"quadratic-ridge",model:ridge,quality:predictionQuality(ridge,selectionRows)}
  ];
  comparison.sort((a,b)=>a.quality.mae-b.quality.mae);
  const selected=comparison[0],frozen=selected.model;
  const uncertainty=calibrateMultiplier(frozen,calibrationRows,confidenceCoverage);
  const validation=runPolicy(agent,validationSeeds,frozen,{mode:"gated",calibrationMultiplier:uncertainty.multiplier});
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
  const partitions=[trainSeeds,modelSelectionSeeds,uncertaintyCalibrationSeeds,validationSeeds,testSeeds,changedDynamicsSeeds,alternateSensorSeeds];
  const all=partitions.flat(),disjoint=new Set(all).size===all.length;
  const stressNonRegression=changedDelta.interval95[0]>=-0.02&&alternateDelta.interval95[0]>=-0.02;
  return {
    protocol:{trainSeeds,modelSelectionSeeds,uncertaintyCalibrationSeeds,validationSeeds,testSeeds,changedDynamicsSeeds,alternateSensorSeeds,
      seedSplitsDisjoint:disjoint,frozenBeforeTest:true,equalActionBudgets:true,steps,horizon,gamma,
      target:"discounted cumulative goal-distance reduction over the next H transitions; first action conditioned, subsequent actions exploratory",
      modelSelection:"choose lower held-out action-value MAE on model-selection seeds; no policy threshold grid search",
      uncertaintyCalibration:"held-out absolute standardized residual quantile on a separate seed partition"},
    modelComparison:comparison.map(x=>({name:x.name,quality:x.quality,diagnostics:x.model.diagnostics()})),
    selectedModel:selected.name,model:frozen.diagnostics(),uncertaintyCalibration:uncertainty,
    validation:{meanImprovement:validation.meanImprovement,proposed:validation.totalProposed,accepted:validation.totalAccepted,
      unsupported:validation.totalUnsupported,lowValue:validation.totalLowValue},
    test,changedDynamics:changed,alternateSensors:alternate,
    pairedEvidence:{gatedVsModelOnly:vsModel,gatedVsRandom:vsRandom,changedVsModelOnly:changedDelta,alternateVsModelOnly:alternateDelta},
    acceptance:{meaningfulSameDynamicsGain:vsModel.interval95[0]>0.01,beatsRandom:vsRandom.interval95[0]>0,
      nonzeroMemoryUse:test.gated.totalAccepted>0,changedDynamicsNonRegression:changedDelta.interval95[0]>=-0.02,
      alternateSensorNonRegression:alternateDelta.interval95[0]>=-0.02,stressNonRegression,gatePass:vsModel.interval95[0]>0.01&&vsRandom.interval95[0]>0&&test.gated.totalAccepted>0&&stressNonRegression},
    diagnosis:{trainActionCounts:Object.fromEntries(ACTIONS.map(a=>[a,train.filter(r=>r.action===a).length])),
      trainingUniqueSeeds:new Set(train.map(r=>r.seed)).size,
      selectionPredictionQuality:predictionQuality(frozen,selectionRows),
      calibrationSupportRate:uncertainty.supportRate,calibrationCoverage:uncertainty.empiricalCoverage,
      interpretation:"Coverage and per-action sample diversity are reported independently from positive/negative utility advantage."},
    limitations:["Synthetic environment only; no real-world validity is implied.","Multi-step return follows an exploratory continuation policy; it is not an optimal long-horizon value function.","Intervals are approximate paired summaries; independent replication is required."]};
}
