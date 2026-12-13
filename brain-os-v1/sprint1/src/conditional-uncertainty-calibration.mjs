import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";
import { collectMultiStepValueExperience, MultiStepActionValueModel } from "./multi-step-action-value.mjs";
import { FrozenGoalRelativeModel } from "./goal-relative-production-comparison.mjs";

const mean = xs => xs.length ? xs.reduce((s,v)=>s+v,0)/xs.length : null;
const quantile = (xs,p) => { const a=[...xs].sort((x,y)=>x-y); if(!a.length)return null; const rank=Math.min(a.length,Math.max(1,Math.ceil((a.length+1)*p))); return a[rank-1]; };
const d2 = (a,b) => a.reduce((s,v,i)=>s+(v-b[i])**2,0);
const regionOf = (z,goal) => { const r=Math.sqrt(d2(z,goal)); return r<.5?"near":r<1?"middle":"far"; };
const cellKey = (action,region) => `${action}|${region}`;

function solve(matrix,vector){
  const n=vector.length,a=matrix.map((r,i)=>[...r,vector[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;
    if(Math.abs(a[p][c])<1e-10)throw new Error("singular E1.2 affine alignment system");
    [a[c],a[p]]=[a[p],a[c]];const q=a[c][c];for(let j=c;j<=n;j++)a[c][j]/=q;
    for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];for(let j=c;j<=n;j++)a[r][j]-=f*a[c][j];}}
  return a.map(r=>r[n]);
}
function fitAffine(pairs){
  const p=3,xtx=Array.from({length:p},()=>Array(p).fill(0)),xty=[Array(p).fill(0),Array(p).fill(0)];
  for(const r of pairs){const x=[1,...r.alternate];for(let i=0;i<p;i++){for(let j=0;j<p;j++)xtx[i][j]+=x[i]*x[j];for(let o=0;o<2;o++)xty[o][i]+=x[i]*r.base[o];}}
  for(let i=1;i<p;i++)xtx[i][i]+=1e-8;
  const beta=xty.map(y=>solve(xtx,y));
  return z=>[0,1].map(o=>beta[o][0]+beta[o][1]*z[0]+beta[o][2]*z[1]);
}
function collectPairedRows(agent,seeds,{steps,horizon,gamma,goalState,alignment=null}){
  const rows=[],pairs=[],goal=agent.encode(observeWorld(goalState,"base"));
  for(const seed of seeds){
    const base=createEpisode(seed,{sensorVariant:"base"}),alternate=createEpisode(seed,{sensorVariant:"alternate"});
    const rng=createRandom(seed^0x61c88647),states=[],actions=[],rewards=[];
    for(let t=0;t<steps;t++){
      const bz=agent.encode(base.observe()),az=agent.encode(alternate.observe());
      pairs.push({base:bz,alternate:az});
      const action=ACTIONS[Math.floor(rng()*ACTIONS.length)],before=Math.sqrt(d2(bz,goal));
      base.step(action);alternate.step(action);
      const after=Math.sqrt(d2(agent.encode(base.observe()),goal));
      states.push({base:bz,alternate:az});actions.push(action);rewards.push(before-after);
    }
    for(let t=0;t<steps;t++){let value=0,discount=1;for(let k=0;k<horizon&&t+k<steps;k++){value+=discount*rewards[t+k];discount*=gamma;}
      const rawZ=states[t].alternate;rows.push({z:alignment?alignment(rawZ):rawZ,rawZ,baseZ:states[t].base,
        action:actions[t],value,seed,step:t});}
  }
  return {rows,pairs,goal};
}
function assertDisjoint(parts){const all=parts.flat();if(new Set(all).size!==all.length)throw new Error("E1.2 seed partitions overlap");}
function calibrationRecords(model,rows,goal){
  const records=[];
  for(const r of rows){const e=model.estimate(r.z,r.action,goal);if(!e.supported||!Number.isFinite(e.standardError))continue;
    records.push({action:r.action,region:regionOf(r.z,goal),ratio:Math.abs(r.value-e.mean)/Math.max(e.standardError,1e-8),se:e.standardError});}
  return records;
}
function fitConditionalCalibration(records,{targetCoverage=.9,minCellSamples=60}={}){
  if(!records.length)throw new Error("E1.2 has no supported calibration records");
  const pooled=quantile(records.map(r=>r.ratio),targetCoverage),groups=new Map();
  for(const r of records){const k=cellKey(r.action,r.region);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r.ratio);}
  const cells={};
  for(const action of ACTIONS)for(const region of ["near","middle","far"]){
    const key=cellKey(action,region),xs=groups.get(key)??[],enough=xs.length>=minCellSamples;
    cells[key]={samples:xs.length,source:enough?"action-region":"pooled",
      multiplier:enough?quantile(xs,targetCoverage):pooled};
  }
  return {targetCoverage,minCellSamples,pooledMultiplier:pooled,cells,
    supportedCalibrationSamples:records.length,
    fallbackCells:Object.values(cells).filter(x=>x.source==="pooled").length};
}
function evaluate(model,rows,goal,calibration){
  const grouped=new Map(),all=[];
  for(const r of rows){const e=model.estimate(r.z,r.action,goal);if(!e.supported||!Number.isFinite(e.standardError))continue;
    const region=regionOf(r.z,goal),key=cellKey(r.action,region),cell=calibration.cells[key],width=2*cell.multiplier*e.standardError;
    const pooledWidth=2*calibration.pooledMultiplier*e.standardError;
    const record={action:r.action,region,covered:Math.abs(r.value-e.mean)<=width/2,width,pooledWidth,absError:Math.abs(r.value-e.mean)};
    all.push(record);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(record);
  }
  const summarize=xs=>({samples:xs.length,coverage:xs.length?xs.filter(x=>x.covered).length/xs.length:null,
    meanIntervalWidth:mean(xs.map(x=>x.width)),pooledOnlyMeanIntervalWidth:mean(xs.map(x=>x.pooledWidth)),\n    conditionalToPooledWidthRatio:mean(xs.map(x=>x.width))/Math.max(mean(xs.map(x=>x.pooledWidth))??0,1e-12),\n    meanAbsoluteError:mean(xs.map(x=>x.absError))});
  const byCell={};for(const action of ACTIONS)for(const region of ["near","middle","far"]){
    const key=cellKey(action,region),xs=grouped.get(key)??[];
    byCell[key]={...summarize(xs),calibrationSource:calibration.cells[key].source,
      calibrationSamples:calibration.cells[key].samples,multiplier:calibration.cells[key].multiplier};
  }
  const byAction={},byRegion={};
  for(const action of ACTIONS)byAction[action]=summarize(all.filter(x=>x.action===action));
  for(const region of ["near","middle","far"])byRegion[region]=summarize(all.filter(x=>x.region===region));
  return {supportedSamples:all.length,totalRows:rows.length,supportRate:all.length/rows.length,
    aggregate:summarize(all),byAction,byRegion,byActionRegion:byCell};
}
export function runConditionalUncertaintyCalibrationExperiment(agent,{
  trainingSeeds=Array.from({length:32},(_,i)=>19500+i),
  alignmentSeeds=Array.from({length:16},(_,i)=>19600+i),
  calibrationSeeds=Array.from({length:24},(_,i)=>20000+i),
  validationSeeds=Array.from({length:16},(_,i)=>20050+i),
  testSeeds=Array.from({length:24},(_,i)=>20100+i),
  steps=80,horizon=6,gamma=.85,goalState=[0,0],targetCoverage=.9,minCellSamples=60
}={}){
  assertDisjoint([trainingSeeds,alignmentSeeds,calibrationSeeds,validationSeeds,testSeeds]);
  const train=collectMultiStepValueExperience(agent,{seeds:trainingSeeds,steps,horizon,gamma,goalState,sensorVariant:"base"});
  const production=new MultiStepActionValueModel(train);
  const candidate=new FrozenGoalRelativeModel(train,{goal:agent.encode(observeWorld(goalState,"base")),ridge:.1});
  const alignmentRows=collectPairedRows(agent,alignmentSeeds,{steps,horizon,gamma,goalState});
  const align=fitAffine(alignmentRows.pairs);
  const calibrationRows=collectPairedRows(agent,calibrationSeeds,{steps,horizon,gamma,goalState,alignment:align}).rows;
  const validationRows=collectPairedRows(agent,validationSeeds,{steps,horizon,gamma,goalState,alignment:align}).rows;
  const testRows=collectPairedRows(agent,testSeeds,{steps,horizon,gamma,goalState,alignment:align}).rows;
  const productionCalibration=fitConditionalCalibration(calibrationRecords(production,calibrationRows,alignmentRows.goal),{targetCoverage,minCellSamples});
  const candidateCalibration=fitConditionalCalibration(calibrationRecords(candidate,calibrationRows,alignmentRows.goal),{targetCoverage,minCellSamples});
  const validation={production:evaluate(production,validationRows,alignmentRows.goal,productionCalibration),
    candidate:evaluate(candidate,validationRows,alignmentRows.goal,candidateCalibration)};
  const test={production:evaluate(production,testRows,alignmentRows.goal,productionCalibration),
    candidate:evaluate(candidate,testRows,alignmentRows.goal,candidateCalibration)};
  const subgroupGates=estimator=>Object.entries(estimator.byActionRegion).filter(([,v])=>v.samples>=minCellSamples)
    .map(([key,v])=>({key,adequatelyPowered:v.samples>=minCellSamples,coverageInRange:v.coverage>=.87&&v.coverage<=.93,
      coverage:v.coverage,samples:v.samples}));
  return {experiment:"SPRINT-1.1.5-E1.2 conditional uncertainty calibration",
    protocol:{trainingSeeds,alignmentSeeds,calibrationSeeds,validationSeeds,testSeeds,seedSplitsDisjoint:true,
      trainingAndAlignmentReusedOnlyToReconstructFrozenE1_1Models:true,
      candidate:"frozen 10-feature goal-relative per-action ridge; ridge 0.1",
      production:"frozen selected local-kernel MultiStepActionValueModel",
      calibration:"independent 90% action × goal-relative-region residual-quantile scales; pooled global fallback below minimum cell count",
      regionBoundaries:{near:"radius < 0.5",middle:"0.5 <= radius < 1.0",far:"radius >= 1.0"},
      targetCoverage,minCellSamples,steps,horizon,gamma,
      modelParametersChanged:false,plannerChanged:false,actionSelectionChanged:false,hiddenSimulatorStateUsed:false},
    samples:{training:train.length,alignmentPairs:alignmentRows.pairs.length,calibration:calibrationRows.length,
      validation:validationRows.length,untouchedTest:testRows.length},
    frozenModels:{production:production.diagnostics(),candidate:candidate.diagnostics()},
    calibration:{production:productionCalibration,candidate:candidateCalibration},
    validation,test,
    subgroupGates:{production:subgroupGates(test.production),candidate:subgroupGates(test.candidate)},
    gates:{aggregateCoverageCandidateInRange:test.candidate.aggregate.coverage>=.87&&test.candidate.aggregate.coverage<=.93,
      aggregateCoverageProductionInRange:test.production.aggregate.coverage>=.87&&test.production.aggregate.coverage<=.93,
      candidateAdequatelyPoweredSubgroupsInRange:subgroupGates(test.candidate).every(x=>x.coverageInRange),
      productionAdequatelyPoweredSubgroupsInRange:subgroupGates(test.production).every(x=>x.coverageInRange),
      candidateNoIndiscriminateWidening:test.candidate.aggregate.conditionalToPooledWidthRatio<=1.05},
    limitations:["The models and affine sensor map are deterministically reconstructed from the frozen E1.1 training/alignment partitions; no model fitting choices or parameters are tuned in E1.2.",
      "Action-region calibration is empirical on synthetic paired affine sensor streams; it does not establish nonlinear or real-world calibration.",
      "Subgroups below minCellSamples use the pooled multiplier and are reported separately; small subgroup coverage is descriptive, not a pass/fail claim.",
      "This experiment changes uncertainty calibration only; no planner, action-selection, or production estimator behavior changes."]};
}
