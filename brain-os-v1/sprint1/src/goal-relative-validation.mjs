import { ACTIONS, observeWorld } from "./world.mjs";
import { collectMultiStepValueExperience } from "./multi-step-action-value.mjs";

const mean = xs => xs.reduce((s,v)=>s+v,0)/Math.max(1,xs.length);
const quantile = (xs,p) => { const a=[...xs].sort((x,y)=>x-y); return a[Math.min(a.length-1,Math.max(0,Math.ceil(p*a.length)-1))]; };
const squared = xs => mean(xs.map(x=>x*x));

function solve(matrix,vector){
  const n=vector.length,a=matrix.map((r,i)=>[...r,vector[i]]);
  for(let c=0;c<n;c++){
    let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;
    if(Math.abs(a[p][c])<1e-10)throw new Error("singular ridge system");
    [a[c],a[p]]=[a[p],a[c]];
    const d=a[c][c];for(let j=c;j<=n;j++)a[c][j]/=d;
    for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=f*a[c][j];}
  }
  return a.map(r=>r[n]);
}
function features(kind,z,action,goal){
  const dx=z[0]-goal[0],dy=z[1]-goal[1],r=Math.hypot(dx,dy),r2=r*r;
  if(kind==="latent-quadratic")return [1,z[0],z[1],z[0]*z[0],z[1]*z[1],z[0]*z[1]];
  if(kind==="goal-relative")return [1,dx,dy,dx*dx,dy*dy,dx*dy,r,r2,dx*r,dy*r];
  throw new Error("unknown frozen representation");
}
function fitPerAction(rows,kind,goal,ridge){
  const fits=new Map();
  for(const action of ACTIONS){
    const group=rows.filter(r=>r.action===action),p=features(kind,group[0]?.z??[0,0],action,goal).length;
    if(group.length<p+2)throw new Error(`insufficient training rows for action ${action}`);
    const raw=group.map(r=>features(kind,r.z,action,goal)),mu=Array(p).fill(0),scale=Array(p).fill(1);
    for(let j=1;j<p;j++){mu[j]=mean(raw.map(x=>x[j]));scale[j]=Math.sqrt(mean(raw.map(x=>(x[j]-mu[j])**2)))||1;}
    const xtx=Array.from({length:p},()=>Array(p).fill(0)),xty=Array(p).fill(0);
    for(let i=0;i<group.length;i++){
      const x=raw[i].map((v,j)=>j===0?1:(v-mu[j])/scale[j]);
      for(let j=0;j<p;j++){xty[j]+=x[j]*group[i].value;for(let k=0;k<p;k++)xtx[j][k]+=x[j]*x[k];}
    }
    for(let j=1;j<p;j++)xtx[j][j]+=ridge;
    fits.set(action,{mu,scale,beta:solve(xtx,xty)});
  }
  return {kind,featureCount:features(kind,[0,0],0,goal).length,goal:[...goal],ridge,fits,
    predict(row,goalOverride=this.goal){const f=this.fits.get(row.action),x=features(this.kind,row.z,row.action,goalOverride).map((v,j)=>j===0?1:(v-f.mu[j])/f.scale[j]);return x.reduce((s,v,j)=>s+v*f.beta[j],0);}};
}
function perSeedMetrics(model,rows,goalOverride){
  const grouped=new Map();
  for(const row of rows){if(!grouped.has(row.seed))grouped.set(row.seed,[]);grouped.get(row.seed).push(row.value-model.predict(row,goalOverride));}
  return [...grouped].sort((a,b)=>a[0]-b[0]).map(([seed,e])=>({seed,samples:e.length,mae:mean(e.map(Math.abs)),rmse:Math.sqrt(squared(e))}));
}
function pairedSummary(candidate,baseline,metric,{bootstrapSamples=10000,bootstrapSeed=99173}={}){
  const bySeed=new Map(baseline.map(x=>[x.seed,x]));
  const paired=candidate.map(c=>{const b=bySeed.get(c.seed);if(!b)throw new Error("paired evaluation seed mismatch");return {seed:c.seed,candidate:c[metric],baseline:b[metric],delta:c[metric]-b[metric]};});
  const deltas=paired.map(x=>x.delta),estimate=mean(deltas),variance=mean(deltas.map(x=>(x-estimate)**2))*deltas.length/Math.max(1,deltas.length-1);
  let state=bootstrapSeed>>>0;const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  const boot=[];
  for(let b=0;b<bootstrapSamples;b++){let total=0;for(let i=0;i<deltas.length;i++)total+=deltas[Math.floor(random()*deltas.length)];boot.push(total/deltas.length);}
  return {metric,definition:"candidate minus baseline; negative favours goal-relative candidate",nSeeds:paired.length,
    meanDelta:estimate,standardError:Math.sqrt(variance/Math.max(1,deltas.length)),
    bootstrap95:[quantile(boot,0.025),quantile(boot,0.975)],candidateMean:mean(candidate.map(x=>x[metric])),
    baselineMean:mean(baseline.map(x=>x[metric])),candidateWins:paired.filter(x=>x.delta<0).length,
    ties:paired.filter(x=>x.delta===0).length,baselineWins:paired.filter(x=>x.delta>0).length,paired};
}
function evaluateCondition(agent,models,seeds,{steps,horizon,gamma,goalState,dynamicsVariant,sensorVariant,bootstrapSeed,bootstrapSamples}){
  const rows=collectMultiStepValueExperience(agent,{seeds,steps,horizon,gamma,goalState,dynamicsVariant,sensorVariant});
  const conditionGoal=agent.encode(observeWorld(goalState,sensorVariant));\n  const perSeed=Object.fromEntries(models.map(m=>[m.kind,perSeedMetrics(m,rows,m.kind==="goal-relative"?conditionGoal:undefined)]));
  const baseline=perSeed["latent-quadratic"],candidate=perSeed["goal-relative"];
  return {protocol:{seeds,stepsPerSeed:steps,horizon,gamma,dynamicsVariant,sensorVariant,\n      goalReference:{sensorVariant,encodedGoal:conditionGoal},
      observationsOnly:true,hiddenSimulatorStateUsed:false},
    samples:rows.length,perSeed,
    paired:{mae:pairedSummary(candidate,baseline,"mae",{bootstrapSeed}),
      rmse:pairedSummary(candidate,baseline,"rmse",{bootstrapSeed:bootstrapSeed+1})}};
}
function assertDisjoint(partitions){
  const all=partitions.flat();if(new Set(all).size!==all.length)throw new Error("Sprint 1.1.5-C seed partitions overlap");
}

export function runGoalRelativeValidation(agent,{
  trainingSeeds=Array.from({length:32},(_,i)=>18000+i),
  sameDynamicsSeeds=Array.from({length:24},(_,i)=>18100+i),
  changedDynamicsSeeds=Array.from({length:24},(_,i)=>18200+i),
  alternateObservationSeeds=Array.from({length:24},(_,i)=>18300+i),
  steps=80,horizon=6,gamma=0.85,ridge=0.1,goalState=[0,0],bootstrapSamples=10000
}={}){
  assertDisjoint([trainingSeeds,sameDynamicsSeeds,changedDynamicsSeeds,alternateObservationSeeds]);
  const train=collectMultiStepValueExperience(agent,{seeds:trainingSeeds,steps,horizon,gamma,goalState});
  const goal=agent.encode(observeWorld(goalState,"base"));
  const baseline=fitPerAction(train,"latent-quadratic",goal,ridge);
  const candidate=fitPerAction(train,"goal-relative",goal,ridge);
  const models=[baseline,candidate];
  const evaluate=(seeds,condition,index)=>evaluateCondition(agent,models,seeds,{steps,horizon,gamma,goalState,
    dynamicsVariant:condition.dynamicsVariant,sensorVariant:condition.sensorVariant,bootstrapSeed:99000+index*17,bootstrapSamples});
  const same=evaluate(sameDynamicsSeeds,{dynamicsVariant:"base",sensorVariant:"base"},0);
  const changed=evaluate(changedDynamicsSeeds,{dynamicsVariant:"changed",sensorVariant:"base"},1);
  const alternate=evaluate(alternateObservationSeeds,{dynamicsVariant:"base",sensorVariant:"alternate"},2);
  const gate=summary=>summary.paired.mae.bootstrap95[1]<0&&summary.paired.rmse.bootstrap95[1]<0;
  const stressNoMaterialRegression=summary=>summary.paired.mae.bootstrap95[1]<=0.01&&summary.paired.rmse.bootstrap95[1]<=0.01;
  const sameDynamicsReproducible=gate(same)&&same.paired.mae.candidateWins>=Math.ceil(sameDynamicsSeeds.length*0.6);
  const stressTransferAcceptable=stressNoMaterialRegression(changed)&&stressNoMaterialRegression(alternate);
  return {experiment:"SPRINT-1.1.5-C frozen goal-relative representation validation",
    protocol:{trainingSeeds,sameDynamicsSeeds,changedDynamicsSeeds,alternateObservationSeeds,
      seedSplitsDisjoint:true,frozenBeforeEvaluation:true,candidate:"10-feature goal-relative per-action ridge",
      candidateFeatures:["1","dx","dy","dx^2","dy^2","dx*dy","radius","radius^2","dx*radius","dy*radius"],
      baseline:"6-feature latent quadratic per-action ridge",ridge,stepsPerSeed:steps,horizon,gamma,
      modelFit:"training partition only; per-feature standardisation fit on training rows only",
      evaluation:"paired on identical per-seed return targets; 10,000 deterministic seed-level bootstrap resamples",
      target:"six-step discounted cumulative goal-distance reduction under uniform exploratory actions",
      estimatorChanged:false,plannerChanged:false,actionSelectionChanged:false,productionPromotion:false},
    sampleCounts:{training:train.length,trainingSeeds:new Set(train.map(r=>r.seed)).size,
      sameDynamics:same.samples,changedDynamics:changed.samples,alternateObservations:alternate.samples},
    sameDynamics:same,changedDynamics:changed,alternateObservations:alternate,
    reproducibilityGate:{sameDynamicsBothMetricsUpper95BelowZero:gate(same),
      changedDynamicsBothMetricsUpper95BelowZero:gate(changed),
      alternateObservationsBothMetricsUpper95BelowZero:gate(alternate),
      sameDynamicsCandidateWinsAtLeast:Math.ceil(sameDynamicsSeeds.length*0.6),
      sameDynamicsReproducible,
      changedDynamicsNoMaterialRegression:stressNoMaterialRegression(changed),
      alternateObservationsNoMaterialRegression:stressNoMaterialRegression(alternate),
      stressTransferAcceptable,
      promotionEligible:sameDynamicsReproducible&&stressTransferAcceptable},
    limitations:["Synthetic finite-horizon value prediction only; not a planner or AGI result.",
      "Bootstrap intervals resample independent seeds, not individual transitions.",
      "Each evaluation condition recomputes the goal reference through that condition’s sensor mapping; the frozen candidate coefficients are not refit.",\n      "Changed dynamics and alternate observations are separate transfer stress tests; passing them does not establish real-world transfer.",
      "The 10-feature candidate remains evaluation-only; production estimator is unchanged."]};
}
