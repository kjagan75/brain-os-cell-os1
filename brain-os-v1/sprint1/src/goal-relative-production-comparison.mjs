import { ACTIONS, observeWorld } from "./world.mjs";
import { collectMultiStepValueExperience, MultiStepActionValueModel } from "./multi-step-action-value.mjs";

const mean = xs => xs.length ? xs.reduce((s,v)=>s+v,0)/xs.length : null;
const quantile = (xs,p) => {
  if(!xs.length) return null;
  const a=[...xs].sort((x,y)=>x-y);
  return a[Math.min(a.length-1,Math.max(0,Math.ceil(p*a.length)-1))];
};
const distance = (a,b) => Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0));

function solve(matrix,vector){
  const n=vector.length,a=matrix.map((r,i)=>[...r,vector[i]]);
  for(let c=0;c<n;c++){
    let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;
    if(Math.abs(a[p][c])<1e-10)throw new Error("singular goal-relative ridge system");
    [a[c],a[p]]=[a[p],a[c]];
    const d=a[c][c];for(let j=c;j<=n;j++)a[c][j]/=d;
    for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=f*a[c][j];}
  }
  return a.map(r=>r[n]);
}
function inverse(matrix){
  const n=matrix.length,cols=[];
  for(let j=0;j<n;j++){const e=Array(n).fill(0);e[j]=1;cols.push(solve(matrix,e));}
  return matrix.map((_,i)=>cols.map(col=>col[i]));
}
function feature(z,goal){
  const dx=z[0]-goal[0],dy=z[1]-goal[1],r=Math.hypot(dx,dy);
  return [1,dx,dy,dx*dx,dy*dy,dx*dy,r,r*r,dx*r,dy*r];
}
function quadratic(x,m){return x.reduce((s,v,i)=>s+v*m[i],0);}

export class FrozenGoalRelativeModel{
  constructor(rows,{goal,ridge=0.1,stateBandwidth=0.22,limit=48,maxNormalizedDistance=3,minEffectiveSupport=3}={}){
    this.goal=[...goal];this.ridge=ridge;this.stateBandwidth=stateBandwidth;this.limit=limit;
    this.maxNormalizedDistance=maxNormalizedDistance;this.minEffectiveSupport=minEffectiveSupport;
    this.byAction=new Map();this.fits=new Map();
    for(const action of ACTIONS){
      const group=rows.filter(r=>r.action===action);
      if(group.length<12)throw new Error(`insufficient goal-relative training rows for action ${action}`);
      this.byAction.set(action,group);
      const raw=group.map(r=>feature(r.z,this.goal)),p=10,mu=Array(p).fill(0),scale=Array(p).fill(1);
      for(let j=1;j<p;j++){mu[j]=mean(raw.map(x=>x[j]));scale[j]=Math.sqrt(mean(raw.map(x=>(x[j]-mu[j])**2)))||1;}
      const xtx=Array.from({length:p},()=>Array(p).fill(0)),xty=Array(p).fill(0);
      for(let i=0;i<group.length;i++){
        const x=raw[i].map((v,j)=>j===0?1:(v-mu[j])/scale[j]);
        for(let j=0;j<p;j++){xty[j]+=x[j]*group[i].value;for(let k=0;k<p;k++)xtx[j][k]+=x[j]*x[k];}
      }
      for(let j=1;j<p;j++)xtx[j][j]+=ridge;
      const inv=inverse(xtx),beta=solve(xtx,xty);
      const residuals=group.map((r,i)=>r.value-quadratic(raw[i].map((v,j)=>j===0?1:(v-mu[j])/scale[j]),beta));
      const sigma2=Math.max(1e-8,residuals.reduce((s,e)=>s+e*e,0)/Math.max(1,group.length-p));
      this.fits.set(action,{mu,scale,inv,beta,sigma2});
    }
  }
  estimate(z,action,goalOverride=this.goal){
    const group=this.byAction.get(action)??[],fit=this.fits.get(action);
    if(!fit||!group.length)return {supported:false,mean:null,standardError:Infinity,effectiveSupport:0,nearestNormalizedDistance:Infinity,samples:0};
    const nearest=group.map(r=>({distance:distance(z,r.z)/this.stateBandwidth}))
      .sort((a,b)=>a.distance-b.distance).slice(0,this.limit);
    const local=nearest.filter(r=>r.distance<=this.maxNormalizedDistance);
    const sw=local.reduce((s,r)=>s+Math.exp(-0.5*r.distance*r.distance),0);
    const sw2=local.reduce((s,r)=>s+Math.exp(-r.distance*r.distance),0);
    const effectiveSupport=sw2?sw*sw/sw2:0;
    const nearestDistance=nearest[0]?.distance??Infinity;
    if(effectiveSupport<this.minEffectiveSupport)return {supported:false,mean:null,standardError:Infinity,effectiveSupport,nearestNormalizedDistance:nearestDistance,samples:local.length};
    const raw=feature(z,goalOverride),x=raw.map((v,j)=>j===0?1:(v-fit.mu[j])/fit.scale[j]);
    const leverage=Math.max(0,quadratic(x,fit.inv.map(row=>row.reduce((s,v,j)=>s+v*x[j],0))));
    return {supported:true,mean:quadratic(x,fit.beta),standardError:Math.sqrt(fit.sigma2*(1+leverage)),
      effectiveSupport,nearestNormalizedDistance:nearestDistance,samples:local.length};
  }
  diagnostics(){
    return {type:"frozen-goal-relative-per-action-ridge",features:10,ridge:this.ridge,
      stateBandwidth:this.stateBandwidth,limit:this.limit,maxNormalizedDistance:this.maxNormalizedDistance,
      minEffectiveSupport:this.minEffectiveSupport,
      actionSamples:Object.fromEntries(ACTIONS.map(a=>[a,this.byAction.get(a)?.length??0]))};
  }
}

function calibrate(model,rows,{goal,targetCoverage=0.9}={}){
  const ratios=[],byAction={},byRegion={near:[],middle:[],far:[]};
  for(const row of rows){
    const e=model.estimate(row.z,row.action,goal);
    if(!e.supported||!Number.isFinite(e.standardError))continue;
    const ratio=Math.abs(row.value-e.mean)/Math.max(e.standardError,1e-8);
    ratios.push(ratio);const record={ratio,error:Math.abs(row.value-e.mean),se:e.standardError};
    (byAction[row.action]??=[]).push(record);
    const radius=distance(row.z,goal);const region=radius<0.5?"near":radius<1.0?"middle":"far";byRegion[region].push(record);
  }
  const multiplier=quantile(ratios,targetCoverage);
  const covered=ratios.filter(x=>x<=multiplier).length;
  return {targetCoverage,multiplier,empiricalCoverage:ratios.length?covered/ratios.length:null,
    supportedCalibrationSamples:ratios.length,totalCalibrationSamples:rows.length,
    supportRate:ratios.length/Math.max(1,rows.length),
    perAction:Object.fromEntries(ACTIONS.map(a=>{
      const g=byAction[a]??[];return [a,{samples:g.length,coverage:g.length?g.filter(x=>x.ratio<=multiplier).length/g.length:null,
        meanIntervalWidth:g.length?mean(g.map(x=>2*multiplier*x.se)):null}];
    })),
    perRegion:Object.fromEntries(Object.entries(byRegion).map(([region,g])=>[region,{samples:g.length,
      coverage:g.length?g.filter(x=>x.ratio<=multiplier).length/g.length:null,
      meanIntervalWidth:g.length?mean(g.map(x=>2*multiplier*x.se)):null}]))};
}
function summarizeBySeed(rows,baselineModel,candidateModel,{goal,baselineMultiplier,candidateMultiplier}){
  const bySeed=new Map(),byAction={};
  let baseSupported=0,candidateSupported=0,candidateFallback=0,productionUnsupported=0,
    candidateSupportedOutsideProduction=0,candidateUncovered=0,baseWidth=[],candidateWidth=[];
  for(const row of rows){
    const b=baselineModel.estimate(row.z,row.action),c=candidateModel.estimate(row.z,row.action,goal);
    const key=row.seed;
    if(!bySeed.has(key))bySeed.set(key,{base:[],candidate:[],candidateSupported:[],baseCovered:[],candidateCovered:[],candidateSupportedCovered:[]});
    const g=bySeed.get(key);
    if(b.supported){
      baseSupported++;
      const err=row.value-b.mean;
      g.base.push(err);
      baseWidth.push(2*baselineMultiplier*b.standardError);
      g.baseCovered.push(Math.abs(err)<=baselineMultiplier*b.standardError);
    }else productionUnsupported++;
    if(c.supported){
      candidateSupported++;
      const err=row.value-c.mean;
      g.candidateSupported.push(err);
      candidateWidth.push(2*candidateMultiplier*c.standardError);
      g.candidateSupportedCovered.push(Math.abs(err)<=candidateMultiplier*c.standardError);
      if(b.supported)g.candidate.push(err);
      else candidateSupportedOutsideProduction++;
    }else{
      candidateFallback++;
      if(b.supported){
        const err=row.value-b.mean;
        g.candidate.push(err);
        g.candidateCovered.push(Math.abs(err)<=baselineMultiplier*b.standardError);
      }else candidateUncovered++;
    }
    (byAction[row.action]??=[]).push({b,c});
  }
  const perSeed=[...bySeed].sort((a,b)=>a[0]-b[0]).map(([seed,g])=>{
    const metric=xs=>({samples:xs.length,mae:xs.length?mean(xs.map(Math.abs)):null,rmse:xs.length?Math.sqrt(mean(xs.map(x=>x*x))):null});
    return {seed,production:metric(g.base),candidateSupportedOnly:metric(g.candidateSupported),candidateWithFallback:metric(g.candidate)};
  });
  const aggregate=field=>{
    const vals=perSeed.map(x=>x[field]).filter(x=>x.samples>0);
    return {seeds:vals.length,samples:vals.reduce((s,x)=>s+x.samples,0),
      mae:mean(vals.map(x=>x.mae)),rmse:Math.sqrt(mean(vals.map(x=>x.rmse*x.rmse)))};
  };
  return {perSeed,aggregate:{production:aggregate("production"),candidateSupportedOnly:aggregate("candidateSupportedOnly"),
      candidateWithFallback:aggregate("candidateWithFallback")},
    support:{productionRate:baseSupported/rows.length,candidateRate:candidateSupported/rows.length,
      candidateFallbackRate:candidateFallback/rows.length,candidateSupported,candidateFallback,
      productionUnsupported,productionUnsupportedRate:productionUnsupported/rows.length,
      candidateSupportedOutsideProduction,candidateUncovered,total:rows.length},
    calibrationOnEvaluation:{
      productionCoverage:mean(perSeed.flatMap(x=>bySeed.get(x.seed).baseCovered)),
      candidateCoverageOnSupported:mean(perSeed.flatMap(x=>bySeed.get(x.seed).candidateSupportedCovered)),
      productionMeanIntervalWidth:mean(baseWidth),candidateMeanIntervalWidth:mean(candidateWidth)},
    byAction:Object.fromEntries(ACTIONS.map(a=>{const g=byAction[a]??[];return [a,{queries:g.length,
      productionSupported:g.filter(x=>x.b.supported).length,candidateSupported:g.filter(x=>x.c.supported).length}];}))};
}
function pairedBootstrap(a,b,{samples=10000,seed=77123}={}){
  const bm=new Map(b.map(x=>[x.seed,x]));const pairs=a.map(x=>{const y=bm.get(x.seed);if(!y)throw new Error("paired seed mismatch");
    return {seed:x.seed,maeDelta:x.mae-y.mae,rmseDelta:x.rmse-y.rmse};});
  const meanDelta=key=>mean(pairs.map(x=>x[key]));
  let state=seed>>>0;const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  const boot={mae:[],rmse:[]};
  for(let i=0;i<samples;i++){let ma=0,rm=0;for(let j=0;j<pairs.length;j++){const p=pairs[Math.floor(rand()*pairs.length)];ma+=p.maeDelta;rm+=p.rmseDelta;}
    boot.mae.push(ma/pairs.length);boot.rmse.push(rm/pairs.length);}
  return {nSeeds:pairs.length,definition:"candidate with production fallback minus production; negative favours candidate",
    mae:{meanDelta:meanDelta("maeDelta"),bootstrap95:[quantile(boot.mae,.025),quantile(boot.mae,.975)]},
    rmse:{meanDelta:meanDelta("rmseDelta"),bootstrap95:[quantile(boot.rmse,.025),quantile(boot.rmse,.975)]},pairs};
}
function assertDisjoint(partitions){
  const all=partitions.flat();if(new Set(all).size!==all.length)throw new Error("Sprint 1.1.5-E seed partitions overlap");
}

export function runGoalRelativeProductionComparison(agent,{
  trainingSeeds=Array.from({length:32},(_,i)=>18800+i),
  modelSelectionSeeds=Array.from({length:16},(_,i)=>18900+i),
  uncertaintyCalibrationSeeds=Array.from({length:24},(_,i)=>19000+i),
  validationSeeds=Array.from({length:16},(_,i)=>19100+i),
  sameDynamicsSeeds=Array.from({length:24},(_,i)=>19200+i),
  changedDynamicsSeeds=Array.from({length:24},(_,i)=>19300+i),
  alternateObservationSeeds=Array.from({length:24},(_,i)=>19400+i),
  steps=80,horizon=6,gamma=0.85,goalState=[0,0],bootstrapSamples=10000,
  targetCoverage=0.9
}={}){
  assertDisjoint([trainingSeeds,modelSelectionSeeds,uncertaintyCalibrationSeeds,validationSeeds,
    sameDynamicsSeeds,changedDynamicsSeeds,alternateObservationSeeds]);
  const train=collectMultiStepValueExperience(agent,{seeds:trainingSeeds,steps,horizon,gamma,goalState});
  const selection=collectMultiStepValueExperience(agent,{seeds:modelSelectionSeeds,steps,horizon,gamma,goalState});
  const calibration=collectMultiStepValueExperience(agent,{seeds:uncertaintyCalibrationSeeds,steps,horizon,gamma,goalState});
  const baseline=new MultiStepActionValueModel(train);
  const candidate=new FrozenGoalRelativeModel(train,{goal:agent.encode(observeWorld(goalState,"base")),ridge:0.1});
  const baselineCalibration=calibrate(baseline,calibration,{goal:candidate.goal,targetCoverage});
  const baselineMultiplier=baselineCalibration.multiplier;
  const candidateCalibration=calibrate(candidate,calibration,{goal:candidate.goal,targetCoverage});
  const validationRows=collectMultiStepValueExperience(agent,{seeds:validationSeeds,steps,horizon,gamma,goalState});
  const validationGoal=agent.encode(observeWorld(goalState,"base"));
  const validation=summarizeBySeed(validationRows,baseline,candidate,{goal:validationGoal,
    baselineMultiplier,candidateMultiplier:candidateCalibration.multiplier});
  const validationProduction=validation.perSeed.filter(x=>x.production.samples>0).map(x=>({seed:x.seed,mae:x.production.mae,rmse:x.production.rmse}));
  const validationCandidate=validation.perSeed.filter(x=>x.candidateWithFallback.samples>0).map(x=>({seed:x.seed,mae:x.candidateWithFallback.mae,rmse:x.candidateWithFallback.rmse}));
  validation.paired=pairedBootstrap(validationCandidate,validationProduction,{samples:bootstrapSamples,seed:88071});
  validation.protocol={seeds:validationSeeds,stepsPerSeed:steps,horizon,gamma,
    purpose:"held-out support/fallback and calibration preflight; not used for model fitting or tuning"};
  const evaluate=(seeds,condition,index)=>{
    const rows=collectMultiStepValueExperience(agent,{seeds,steps,horizon,gamma,goalState,
      dynamicsVariant:condition.dynamicsVariant,sensorVariant:condition.sensorVariant});
    const goal=agent.encode(observeWorld(goalState,condition.sensorVariant));
    const result=summarizeBySeed(rows,baseline,candidate,{goal,baselineMultiplier,candidateMultiplier:candidateCalibration.multiplier});
    const prod=result.perSeed.filter(x=>x.production.samples>0).map(x=>({seed:x.seed,mae:x.production.mae,rmse:x.production.rmse}));
    const cand=result.perSeed.filter(x=>x.candidateWithFallback.samples>0).map(x=>({seed:x.seed,mae:x.candidateWithFallback.mae,rmse:x.candidateWithFallback.rmse}));
    result.paired=pairedBootstrap(cand,prod,{samples:bootstrapSamples,seed:88100+index*31});
    result.protocol={seeds,stepsPerSeed:steps,horizon,gamma,dynamicsVariant:condition.dynamicsVariant,sensorVariant:condition.sensorVariant,
      goalReference:{sensorVariant:condition.sensorVariant,encodedGoal:goal},observationsOnly:true,hiddenSimulatorStateUsed:false};
    return result;
  };
  const same=evaluate(sameDynamicsSeeds,{dynamicsVariant:"base",sensorVariant:"base"},0);
  const changed=evaluate(changedDynamicsSeeds,{dynamicsVariant:"changed",sensorVariant:"base"},1);
  const alternate=evaluate(alternateObservationSeeds,{dynamicsVariant:"base",sensorVariant:"alternate"},2);
  return {experiment:"SPRINT-1.1.5-E1 frozen goal-relative vs selected local-kernel production estimator",
    protocol:{trainingSeeds,modelSelectionSeeds,uncertaintyCalibrationSeeds,validationSeeds,sameDynamicsSeeds,changedDynamicsSeeds,alternateObservationSeeds,
      seedSplitsDisjoint:true,candidateFrozen:true,candidate:"10-feature goal-relative per-action ridge",candidateRidge:0.1,
      productionBaseline:"selected local-kernel MultiStepActionValueModel",secondaryBaseline:"latent-quadratic ridge not used in this E1 comparison",
      sharedTrainingRows:true,sharedTargetDefinition:true,stepsPerSeed:steps,horizon,gamma,targetCoverage,
      modelSelectionPartitionPurpose:"reserved for implementation/preflight choices only; no test tuning",
      uncertaintyCalibrationPartition:"disjoint; each estimator calibrated independently",
      target:"six-step discounted cumulative goal-distance reduction under uniform exploratory continuation",
      productionEstimatorChanged:false,plannerChanged:false,actionSelectionChanged:false},
    sampleCounts:{training:train.length,trainingSeeds:new Set(train.map(r=>r.seed)).size,
      modelSelection:selection.length,calibration:calibration.length,validation:validationRows.length,
      sameDynamics:same.sampleCount??same.support.total,changedDynamics:changed.support.total,alternateObservations:alternate.support.total},
    models:{production:baseline.diagnostics(),candidate:candidate.diagnostics()},
    validation,
    uncertainty:{production:baselineCalibration,candidate:candidateCalibration},
    sameDynamics:same,changedDynamics:changed,alternateObservations:alternate,
    gates:{sameDynamicsPredictionImprovement:same.paired.mae.bootstrap95[1]<0&&same.paired.rmse.bootstrap95[1]<0,
      changedDynamicsNoMaterialRegression:changed.paired.mae.bootstrap95[1]<=0.01&&changed.paired.rmse.bootstrap95[1]<=0.01,
      alternateObservationsNoMaterialRegression:alternate.paired.mae.bootstrap95[1]<=0.01&&alternate.paired.rmse.bootstrap95[1]<=0.01,
      uncertaintyCoverageCandidateInRange:candidateCalibration.empiricalCoverage>=0.87&&candidateCalibration.empiricalCoverage<=0.93,
      uncertaintyCoverageProductionInRange:baselineCalibration.empiricalCoverage>=0.87&&baselineCalibration.empiricalCoverage<=0.93},
    limitations:["Synthetic finite-horizon prediction comparison; no policy effect is tested in E1.",
      "Candidate unsupported predictions fall back to the unchanged local-kernel estimator.",
      "Calibration coverage is empirical on a disjoint calibration partition; untouched evaluation coverage is reported separately.",
      "Model-selection seeds are reserved for future implementation choices and are not used to tune the frozen candidate.",
      "No real-world transfer, autonomous representation discovery, or AGI claim is implied."]};
}
