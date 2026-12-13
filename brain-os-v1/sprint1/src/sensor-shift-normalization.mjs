import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";
import { MultiStepActionValueModel, collectMultiStepValueExperience } from "./multi-step-action-value.mjs";
import { FrozenGoalRelativeModel } from "./goal-relative-production-comparison.mjs";

const mean = xs => xs.length ? xs.reduce((s,v)=>s+v,0)/xs.length : null;
const variance = xs => xs.length ? mean(xs.map(v=>(v-mean(xs))**2)) : null;
const d2 = (a,b) => a.reduce((s,v,i)=>s+(v-b[i])**2,0);
const quantile = (xs,p) => { const a=[...xs].sort((x,y)=>x-y); return a.length?a[Math.min(a.length-1,Math.ceil(p*a.length)-1)]:null; };

function solve(matrix,vector){
  const n=vector.length,a=matrix.map((r,i)=>[...r,vector[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;
    if(Math.abs(a[p][c])<1e-10)throw new Error("singular sensor-alignment system");
    [a[c],a[p]]=[a[p],a[c]];const q=a[c][c];for(let j=c;j<=n;j++)a[c][j]/=q;
    for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=f*a[c][j];}}
  return a.map(r=>r[n]);
}
function fitAffineAlignment(pairs){
  if(pairs.length<20)throw new Error("sensor alignment requires at least 20 paired observations");
  const p=3,xtx=Array.from({length:p},()=>Array(p).fill(0)),xty=[Array(p).fill(0),Array(p).fill(0)];
  for(const row of pairs){const x=[1,...row.alternate];for(let i=0;i<p;i++){for(let j=0;j<p;j++)xtx[i][j]+=x[i]*x[j];
    for(let o=0;o<2;o++)xty[o][i]+=x[i]*row.base[o];}}
  for(let i=1;i<p;i++)xtx[i][i]+=1e-8;
  const beta=xty.map(y=>solve(xtx,y));
  const map=z=>[0,1].map(o=>beta[o][0]+beta[o][1]*z[0]+beta[o][2]*z[1]);
  const errors=pairs.map(r=>Math.sqrt(d2(map(r.alternate),r.base)));
  return {map,beta,diagnostics:{pairedObservations:pairs.length,fitRmse:Math.sqrt(mean(errors.map(x=>x*x))),
    fitMae:mean(errors),fitP95:quantile(errors,.95),method:"ordinary least-squares affine map from alternate latent coordinates to base latent coordinates"}};
}
function collectPairedSensorRows(agent,seeds,{steps=80,horizon=6,gamma=.85,goalState=[0,0],alignment=null}={}){
  const goal=agent.encode(observeWorld(goalState,"base")),rows=[],pairs=[];
  for(const seed of seeds){
    const base=createEpisode(seed,{sensorVariant:"base"}),alternate=createEpisode(seed,{sensorVariant:"alternate"});
    const rng=createRandom(seed^0x61c88647),states=[],actions=[],rewards=[];
    for(let t=0;t<steps;t++){
      const baseZ=agent.encode(base.observe()),alternateZ=agent.encode(alternate.observe());
      pairs.push({base:baseZ,alternate:alternateZ,seed,step:t});
      const action=ACTIONS[Math.floor(rng()*ACTIONS.length)],before=Math.sqrt(d2(baseZ,goal));
      base.step(action);alternate.step(action);
      const nextBaseZ=agent.encode(base.observe()),after=Math.sqrt(d2(nextBaseZ,goal));
      states.push({base:baseZ,alternate:alternateZ});actions.push(action);rewards.push(before-after);
    }
    for(let t=0;t<steps;t++){let value=0,discount=1;
      for(let k=0;k<horizon&&t+k<steps;k++){value+=discount*rewards[t+k];discount*=gamma;}
      const z=states[t].alternate,alignedZ=alignment?alignment(z):z;
      rows.push({z:alignedZ,rawZ:z,baseZ:states[t].base,action:actions[t],value,seed,step:t,horizon:Math.min(horizon,steps-t)});
    }
  }
  return {rows,pairs,goal};
}
function calibrate(model,rows,goal){
  const ratios=[];
  for(const r of rows){const e=model.estimate(r.z,r.action,goal);if(e.supported&&Number.isFinite(e.standardError))
    ratios.push(Math.abs(r.value-e.mean)/Math.max(e.standardError,1e-8));}
  const multiplier=quantile(ratios,.9);
  return {multiplier,targetCoverage:.9,supported:ratios.length,total:rows.length,
    empiricalCoverage:ratios.filter(x=>x<=multiplier).length/Math.max(1,ratios.length)};
}
function evaluate(model,rows,goal,multiplier){
  const seeds=new Map(),byAction={};let supported=0,covered=0,widths=[],residuals=[];
  for(const r of rows){const e=model.estimate(r.z,r.action,goal);if(!e.supported)continue;
    supported++;const error=r.value-e.mean,abs=Math.abs(error),isCovered=abs<=multiplier*e.standardError;
    if(isCovered)covered++;widths.push(2*multiplier*e.standardError);residuals.push({abs,error,se:e.standardError,covered:isCovered,action:r.action,radius:Math.sqrt(d2(r.z,goal))});
    if(!seeds.has(r.seed))seeds.set(r.seed,[]);seeds.get(r.seed).push(error);
    (byAction[r.action]??=[]).push({abs,covered:isCovered});
  }
  const perSeed=[...seeds].sort((a,b)=>a[0]-b[0]).map(([seed,es])=>({seed,mae:mean(es.map(Math.abs)),rmse:Math.sqrt(mean(es.map(x=>x*x))),samples:es.length}));
  const regions={near:[],middle:[],far:[]};for(const r of residuals)regions[r.radius<.5?"near":r.radius<1?"middle":"far"].push(r);
  const summarize=g=>({samples:g.length,mae:mean(g.map(x=>x.abs)),coverage:g.length?g.filter(x=>x.covered).length/g.length:null});
  return {perSeed,aggregate:{seeds:perSeed.length,samples:supported,mae:mean(perSeed.map(x=>x.mae)),
      rmse:Math.sqrt(mean(perSeed.map(x=>x.rmse*x.rmse)))},
    supportRate:supported/rows.length,supported,total:rows.length,coverage:supported?covered/supported:null,
    meanIntervalWidth:mean(widths),byAction:Object.fromEntries(ACTIONS.map(a=>[a,summarize(byAction[a]??[])])),
    byRegion:Object.fromEntries(Object.entries(regions).map(([k,g])=>[k,summarize(g)]))};
}
function pairedBootstrap(candidate,production,{samples=5000,seed=99221}={}){
  const pmap=new Map(production.perSeed.map(x=>[x.seed,x])),pairs=candidate.perSeed.map(x=>{const y=pmap.get(x.seed);if(!y)throw new Error("sensor-shift paired seed mismatch");return {seed:x.seed,mae:x.mae-y.mae,rmse:x.rmse-y.rmse};});
  let state=seed>>>0;const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  const b={mae:[],rmse:[]};for(let i=0;i<samples;i++){let a=0,r=0;for(let j=0;j<pairs.length;j++){const q=pairs[Math.floor(rand()*pairs.length)];a+=q.mae;r+=q.rmse;}b.mae.push(a/pairs.length);b.rmse.push(r/pairs.length);}
  return {nSeeds:pairs.length,mae:{meanDelta:mean(pairs.map(x=>x.mae)),ci95:[quantile(b.mae,.025),quantile(b.mae,.975)]},
    rmse:{meanDelta:mean(pairs.map(x=>x.rmse)),ci95:[quantile(b.rmse,.025),quantile(b.rmse,.975)]},pairs};
}
function distributionShift(train,pairedBase,raw,aligned){
  const stats=xs=>[0,1].map(j=>({mean:mean(xs.map(x=>x[j])),sd:Math.sqrt(variance(xs.map(x=>x[j])))}));
  const training=stats(train),paired=stats(pairedBase),before=stats(raw),after=stats(aligned);
  return {baseTraining:training,pairedBaseTest:paired,alternateBeforeAlignment:before,alternateAfterAlignment:after,
    standardizedMeanShiftBefore:before.map((x,j)=>(x.mean-paired[j].mean)/Math.max(training[j].sd,1e-8)),
    standardizedMeanShiftAfter:after.map((x,j)=>(x.mean-paired[j].mean)/Math.max(training[j].sd,1e-8)),
    standardizedScaleBefore:before.map((x,j)=>x.sd/Math.max(paired[j].sd,1e-8)),
    standardizedScaleAfter:after.map((x,j)=>x.sd/Math.max(paired[j].sd,1e-8))};
}
function assertDisjoint(parts){const all=parts.flat();if(new Set(all).size!==all.length)throw new Error("E1.1 seed partitions overlap");}

export function runSensorShiftNormalizationExperiment(agent,{
  trainingSeeds=Array.from({length:32},(_,i)=>19500+i),
  alignmentSeeds=Array.from({length:16},(_,i)=>19600+i),
  calibrationSeeds=Array.from({length:24},(_,i)=>19700+i),
  validationSeeds=Array.from({length:16},(_,i)=>19800+i),
  testSeeds=Array.from({length:24},(_,i)=>19900+i),
  steps=80,horizon=6,gamma=.85,goalState=[0,0],bootstrapSamples=5000
}={}){
  assertDisjoint([trainingSeeds,alignmentSeeds,calibrationSeeds,validationSeeds,testSeeds]);
  const train=collectMultiStepValueExperience(agent,{seeds:trainingSeeds,steps,horizon,gamma,goalState,sensorVariant:"base"});
  const production=new MultiStepActionValueModel(train),candidate=new FrozenGoalRelativeModel(train,{goal:agent.encode(observeWorld(goalState,"base")),ridge:.1});
  const alignRows=collectPairedSensorRows(agent,alignmentSeeds,{steps,horizon,gamma,goalState});
  const fitted=fitAffineAlignment(alignRows.pairs);
  const aligned=z=>fitted.map(z);
  const calibration=collectPairedSensorRows(agent,calibrationSeeds,{steps,horizon,gamma,goalState,alignment:aligned}).rows;
  const validation=collectPairedSensorRows(agent,validationSeeds,{steps,horizon,gamma,goalState,alignment:aligned}).rows;
  const test=collectPairedSensorRows(agent,testSeeds,{steps,horizon,gamma,goalState,alignment:aligned});
  const prodCal=calibrate(production,calibration,alignRows.goal),candCal=calibrate(candidate,calibration,alignRows.goal);
  const prodValidation=evaluate(production,validation,alignRows.goal,prodCal.multiplier);
  const candValidation=evaluate(candidate,validation,alignRows.goal,candCal.multiplier);
  const prodTest=evaluate(production,test.rows,alignRows.goal,prodCal.multiplier);
  const candTest=evaluate(candidate,test.rows,alignRows.goal,candCal.multiplier);
  const rawRows=test.rows.map(r=>({...r,z:r.rawZ}));
  const prodRaw=evaluate(production,rawRows,alignRows.goal,prodCal.multiplier);
  const candRaw=evaluate(candidate,rawRows,alignRows.goal, candCal.multiplier);
  const baseZ=train.map(r=>r.z),rawZ=test.rows.map(r=>r.rawZ),alignedZ=test.rows.map(r=>r.z);
  const alignmentErrors=test.rows.map(r=>Math.sqrt(d2(r.z,r.baseZ)));
  const heldOutAlignment={pairedObservations:alignmentErrors.length,mae:mean(alignmentErrors),
    rmse:Math.sqrt(mean(alignmentErrors.map(x=>x*x))),p95:quantile(alignmentErrors,.95)};
  const perActionRaw={},perActionAligned={};
  for(const a of ACTIONS){perActionRaw[a]=rawRows.filter(r=>r.action===a).length;perActionAligned[a]=test.rows.filter(r=>r.action===a).length;}
  return {experiment:"SPRINT-1.1.5-E1.1 sensor-shift affine normalization diagnostic",
    protocol:{trainingSeeds,alignmentSeeds,calibrationSeeds,validationSeeds,testSeeds,seedSplitsDisjoint:true,
      pairedSensorStreams:true,alignmentUsesOnlyObservedLatentPairs:true,hiddenSimulatorStateUsed:false,
      candidate:"frozen 10-feature goal-relative per-action ridge; ridge 0.1",
      baseline:"selected local-kernel MultiStepActionValueModel",
      trainingTargets:"six-step discounted base-coordinate goal-distance reduction",
      alignment:"affine least-squares map alternate latent coordinates -> base latent coordinates; fit only on alignment seeds",
      calibration:"independent 90% residual-quantile calibration on paired alternate-sensor calibration seeds",
      steps,horizon,gamma,productionEstimatorChanged:false,plannerChanged:false,actionSelectionChanged:false},
    samples:{training:train.length,alignmentPairs:alignRows.pairs.length,calibration:calibration.length,
      validation:validation.length,test:test.rows.length},
    alignment:{...fitted.diagnostics,coefficients:fitted.beta,heldOut:heldOutAlignment},
    distributionShift:distributionShift(baseZ,test.rows.map(r=>r.baseZ),rawZ,alignedZ),
    support:{productionRaw:prodRaw.supportRate,candidateRaw:candRaw.supportRate,
      productionAligned:prodTest.supportRate,candidateAligned:candTest.supportRate},
    calibration:{production:prodCal,candidate:candCal},
    validation:{production:prodValidation.aggregate,candidate:candValidation.aggregate},
    test:{productionRaw:prodRaw.aggregate,candidateRaw:candRaw.aggregate,
      productionAligned:prodTest,candidateAligned:candTest,
      pairedAligned:pairedBootstrap(candTest,prodTest,{samples:bootstrapSamples})},
    gates:{alignmentFitRmseAcceptable:fitted.diagnostics.fitRmse<.05,alignmentHeldOutRmseAcceptable:heldOutAlignment.rmse<.05,
      candidateAlignedNoRegression:pairedBootstrap(candTest,prodTest,{samples:bootstrapSamples}).mae.ci95[1]<=.01&&
        pairedBootstrap(candTest,prodTest,{samples:bootstrapSamples}).rmse.ci95[1]<=.01,
      candidateCalibrationAcceptable:candCal.empiricalCoverage>=.87&&candCal.empiricalCoverage<=.93,
      candidateCoverageNotBelowProduction: (candTest.coverage??0)>=(prodTest.coverage??0)-.03},
    limitations:["Paired sensor calibration is an explicit calibration requirement; it is not unsupervised sensor discovery.",
      "Synthetic paired observation streams use identical seeded actions but never expose hidden simulator state to the learner.",
      "Affine alignment may not handle nonlinear sensor drift; test on held-out seeds and do not infer real-world transfer.",
      "This is prediction and uncertainty validation only; no policy/action-selection effect is tested."]};
}
