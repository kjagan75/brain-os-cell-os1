import { makeRng } from "./rng.mjs";
import { WORLDS, CONDITIONS, observeEpisode } from "./world.mjs";

export const MNAR_SENSITIVITY = Object.freeze({minDelta:-0.5,maxDelta:0.5,step:0.1,effectThreshold:0.35});

function mean(xs){return xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;}

export function estimateMissingOutcomeSensitivity(rows, options=MNAR_SENSITIVITY) {
  const {minDelta,maxDelta,step,effectThreshold}=options;
  if (!(Number.isFinite(minDelta)&&Number.isFinite(maxDelta)&&Number.isFinite(step)&&step>0&&minDelta<=maxDelta))
    throw new RangeError("Invalid sensitivity range");
  const arms=[-1,1].map(x=>{
    const assigned=rows.filter(r=>r.requestedX===x);
    const observed=assigned.filter(r=>r.y!==null).map(r=>r.y);
    return {x,assigned:assigned.length,observed:observed.length,missing:assigned.length-observed.length,
      observationRate:assigned.length?observed.length/assigned.length:null,
      missingRate:assigned.length?(assigned.length-observed.length)/assigned.length:null,
      observedMean:mean(observed)};
  });
  if(arms.some(a=>a.observedMean===null||a.assigned===0))
    return {status:"undetermined",reason:"insufficient observed outcomes",arms,effectRange:null,grid:[]};
  const grid=[];
  const steps=Math.round((maxDelta-minDelta)/step);
  for(let i=0;i<=steps;i++) for(let j=0;j<=steps;j++) {
    const deltaMinus=minDelta+i*step,deltaPlus=minDelta+j*step;
    const adjustedMinus=arms[0].observedMean+arms[0].missingRate*deltaMinus;
    const adjustedPlus=arms[1].observedMean+arms[1].missingRate*deltaPlus;
    const effect=(adjustedPlus-adjustedMinus)/2;
    grid.push({deltaMinus:Number(deltaMinus.toFixed(8)),deltaPlus:Number(deltaPlus.toFixed(8)),effect,
      conclusion:Math.abs(effect)>=effectThreshold?"causal-effect-supported":"no-causal-effect-detected"});
  }
  const effects=grid.map(x=>x.effect);
  const conclusions=[...new Set(grid.map(x=>x.conclusion))];
  return {status:conclusions.length===1?conclusions[0]:"sensitivity-dependent",
    robust:conclusions.length===1,arms,effectRange:{min:Math.min(...effects),max:Math.max(...effects)},
    sensitivity:{...options,gridPoints:grid.length},grid};
}

export function runMissingOutcomeSensitivity({seeds=Array.from({length:200},(_,i)=>3001+i),budget=600}={}) {
  const cases=[];
  for(const condition of CONDITIONS) for(const world of WORLDS) for(const seed of seeds) {
    const rng=makeRng(seed*1009+WORLDS.indexOf(world)*97+CONDITIONS.indexOf(condition)*17);
    const rows=observeEpisode(rng,world,"intervention",budget,condition);
    const estimate=estimateMissingOutcomeSensitivity(rows);
    const completeCaseEffect=estimate.arms.every(a=>a.observedMean!==null)
      ?(estimate.arms[1].observedMean-estimate.arms[0].observedMean)/2:null;
    const truth=world==="DIRECT"?1.2:world==="HIDDEN_MEDIATION"?0.96:0;
    cases.push({seed,world,condition:condition.name,truth,completeCaseEffect,
      completeCaseBias:completeCaseEffect===null?null:completeCaseEffect-truth,
      status:estimate.status,robust:estimate.robust,effectRange:estimate.effectRange,
      arms:estimate.arms.map(({x,assigned,observed,missing,observationRate})=>
        ({x,assigned,observed,missing,observationRate}))});
  }
  const grouped={};
  for(const world of WORLDS) for(const condition of CONDITIONS) {
    const rows=cases.filter(x=>x.world===world&&x.condition===condition.name);
    const avg=(key)=>rows.reduce((s,x)=>s+(x[key]??0),0)/rows.filter(x=>x[key]!==null).length;
    grouped[`${world}/${condition.name}`]={
      cases:rows.length,
      meanObservationRateMinus:rows.reduce((s,x)=>s+x.arms[0].observationRate,0)/rows.length,
      meanObservationRatePlus:rows.reduce((s,x)=>s+x.arms[1].observationRate,0)/rows.length,
      meanCompleteCaseBias:avg("completeCaseBias"),
      sensitivityRobustRate:rows.filter(x=>x.robust).length/rows.length,
      sensitivityDependentRate:rows.filter(x=>x.status==="sensitivity-dependent").length/rows.length
    };
  }
  return {protocol:{seeds:[Math.min(...seeds),Math.max(...seeds)],seedCount:seeds.length,
    interventionBudget:budget,sensitivity:MNAR_SENSITIVITY,conditions:CONDITIONS.map(x=>x.name)},
    byWorldCondition:grouped,cases};
}

if(import.meta.url===`file://${process.argv[1]}`) console.log(JSON.stringify(runMissingOutcomeSensitivity(),null,2));
