import { makeRng } from "./rng.mjs";
import { WORLDS, CONDITIONS } from "./world.mjs";
import { observeInterventionAtX } from "./intervention-world.mjs";
import { learnInterventionalEffect } from "./learner.mjs";
function wilsonInterval(successes,total,z=1.959963984540054){
  if(total===0)return {lower:null,upper:null};
  const p=successes/total,z2=z*z,d=1+z2/total;
  const center=(p+z2/(2*total))/d;
  const half=z*Math.sqrt((p*(1-p)+z2/(4*total))/total)/d;
  return {lower:Math.max(0,center-half),upper:Math.min(1,center+half)};
}

export const COMPARATOR_BUDGET=600;

function selectAction(policy,rows,tieRng) {
  if(policy==="random") return tieRng()<0.5?-1:1;
  if(policy!=="adaptive-balance") throw new RangeError("Unknown policy");
  const minus=rows.filter(r=>r.requestedX===-1&&r.y!==null).length;
  const plus=rows.filter(r=>r.requestedX===1&&r.y!==null).length;
  if(minus<plus) return -1;
  if(plus<minus) return 1;
  return tieRng()<0.5?-1:1;
}

function mean(xs){return xs.reduce((s,x)=>s+x,0)/Math.max(1,xs.length);}
function intervalMean(xs){
  if(!xs.length)return {lower:null,upper:null};
  const m=mean(xs);
  if(xs.length===1)return {lower:null,upper:null};
  const v=xs.reduce((s,x)=>s+(x-m)**2,0)/(xs.length-1);
  const half=1.959963984540054*Math.sqrt(v/xs.length);
  return {lower:m-half,upper:m+half};
}

function pairedSeedClusterSummary(cases){
  const seeds=[...new Set(cases.map(x=>x.seed))].sort((a,b)=>a-b);
  const strata=[...new Set(cases.map(x=>`${x.world}/${x.condition}`))].sort();
  const differences=seeds.map(seed=>{
    const perStratum=strata.map(key=>{
      const [world,condition]=key.split("/");
      const random=cases.find(x=>x.seed===seed&&x.world===world&&x.condition===condition&&x.policy==="random");
      const adaptive=cases.find(x=>x.seed===seed&&x.world===world&&x.condition===condition&&x.policy==="adaptive-balance");
      if(!random||!adaptive||random.absoluteEffectError===null||adaptive.absoluteEffectError===null)
        throw new Error(`Incomplete paired seed cluster: ${seed}/${key}`);
      return random.absoluteEffectError-adaptive.absoluteEffectError;
    });
    return mean(perStratum);
  });
  if(differences.length!==20) throw new Error(`Expected 20 independent seed clusters, received ${differences.length}`);
  const center=mean(differences);
  const variance=differences.reduce((s,x)=>s+(x-center)**2,0)/(differences.length-1);
  const standardError=Math.sqrt(variance/differences.length);
  // Two-sided 95% Student-t critical value for 19 degrees of freedom.
  const criticalValue=2.093024054;
  return {
    clusterCount:differences.length,strataPerCluster:strata.length,
    meanDifference: center,standardError,degreesOfFreedom:differences.length-1,
    criticalValue,
    confidenceInterval95:{lower:center-criticalValue*standardError,upper:center+criticalValue*standardError},
    perSeedMeanDifferences:differences
  };
}

function runOne(seed,world,condition,policy){
  const rows=[];
  const worldIndex=WORLDS.indexOf(world),conditionIndex=CONDITIONS.indexOf(condition);
  for(let i=0;i<COMPARATOR_BUDGET;i++){
    // Per-step environment streams are shared across policies (common random numbers).
    const envRng=makeRng(seed*1000003+worldIndex*100003+conditionIndex*10007+i*97+11);
    const tieRng=makeRng(seed*1000003+worldIndex*100003+conditionIndex*10007+i*97+53);
    const x=selectAction(policy,rows,tieRng);
    rows.push(observeInterventionAtX(envRng,world,x,condition));
  }
  const learned=learnInterventionalEffect(rows);
  const truth=world==="LATENT_CONFOUNDING"?0:(world==="DIRECT"?1.2:0.96);
  const expected=truth!==0;
  const predicted=learned.status==="causal-effect-supported";
  return {
    policy,seed,world,condition:condition.name,budget:rows.length,
    effectiveMinus:rows.filter(r=>r.requestedX===-1&&r.y!==null).length,
    effectivePlus:rows.filter(r=>r.requestedX===1&&r.y!==null).length,
    status:learned.status,correct:expected===predicted,
    absoluteEffectError:learned.effect===null?null:Math.abs(learned.effect-truth)
  };
}

export function runInterventionPolicyComparison(){
  const cases=[];
  for(const condition of CONDITIONS)for(const world of WORLDS)for(let seed=1001;seed<=1020;seed++){
    cases.push(runOne(seed,world,condition,"random"));
    cases.push(runOne(seed,world,condition,"adaptive-balance"));
  }
  const summarize=policy=>{
    const rows=cases.filter(x=>x.policy===policy);
    const answered=rows.filter(x=>x.status!=="undetermined");
    const correct=rows.filter(x=>x.correct).length;
    const errors=rows.map(x=>x.absoluteEffectError).filter(x=>x!==null);
    return {
      policy,totalCases:rows.length,totalInterventionBudget:rows.reduce((s,x)=>s+x.budget,0),
      perCaseBudget:COMPARATOR_BUDGET,accuracy:correct/rows.length,
      accuracy95Wilson:wilsonInterval(correct,rows.length),
      coverage:answered.length/rows.length,
      selectiveAccuracy:answered.length?answered.filter(x=>x.correct).length/answered.length:null,
      meanAbsoluteEffectError:mean(errors),
      meanEffectiveMinus:mean(rows.map(x=>x.effectiveMinus)),
      meanEffectivePlus:mean(rows.map(x=>x.effectivePlus))
    };
  };
  const random=summarize("random"),adaptiveBalance=summarize("adaptive-balance");
  const paired=[];
  for(const condition of CONDITIONS)for(const world of WORLDS)for(let seed=1001;seed<=1020;seed++){
    const r=cases.find(x=>x.policy==="random"&&x.seed===seed&&x.world===world&&x.condition===condition.name);
    const g=cases.find(x=>x.policy==="adaptive-balance"&&x.seed===seed&&x.world===world&&x.condition===condition.name);
    if(r.absoluteEffectError!==null&&g.absoluteEffectError!==null)
      paired.push(r.absoluteEffectError-g.absoluteEffectError);
  }
  const seedCluster=pairedSeedClusterSummary(cases);
  return {
    design:"Adaptive sample-balance allocation: choose the arm with fewer observed non-missing outcomes; random baseline chooses either arm with probability 0.5. This is a simple adaptive allocation heuristic, not Bayesian information-gain optimization.",
    equalBudget:random.totalInterventionBudget===adaptiveBalance.totalInterventionBudget&&random.perCaseBudget===adaptiveBalance.perCaseBudget,
    random,adaptiveBalance,
    pairedMeanErrorDifferenceRandomMinusAdaptive:mean(paired),
    pairedCaseLevelNaive95Normal:intervalMean(paired),
    pairedSeedClusterCount:seedCluster.clusterCount,
    pairedSeedClusterMeanErrorDifferenceRandomMinusAdaptive:seedCluster.meanDifference,
    pairedSeedClusterMeanErrorDifference95T:seedCluster,
    adaptiveWins:paired.filter(x=>x>0).length,
    randomWins:paired.filter(x=>x<0).length,
    ties:paired.filter(x=>x===0).length,
    cases
  };
}
