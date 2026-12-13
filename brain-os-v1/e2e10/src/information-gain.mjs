import { makeRng } from "./rng.mjs";
import { WORLDS, CONDITIONS } from "./world.mjs";
import { observeInterventionAtX } from "./intervention-world.mjs";
import { calibrationMetrics } from "./calibration.mjs";

export const BAYESIAN_POLICY_SEEDS=Object.freeze(Array.from({length:200},(_,i)=>4001+i));
export const BAYESIAN_POLICY_BUDGET=600;
export const CANDIDATE_DOSES=Object.freeze([-1,0,1]);
const HYPOTHESES=Object.freeze(["DIRECT","LATENT_CONFOUNDING","HIDDEN_MEDIATION"]);
const GRID_MIN=-5, GRID_MAX=5, GRID_STEP=0.2;

function model(world,x) {
  if(world==="DIRECT") return {mean:1.2*x,sd:0.35};
  if(world==="LATENT_CONFOUNDING") return {mean:0,sd:Math.sqrt(1.2*1.2+0.35*0.35)};
  return {mean:0.96*x,sd:Math.sqrt(0.24*0.24+0.35*0.35)};
}
function pdf(y,{mean,sd}) {
  const z=(y-mean)/sd;
  return Math.exp(-0.5*z*z)/(sd*Math.sqrt(2*Math.PI));
}
function missingProbability(y,condition) {
  return condition.missingness==="mcar"?condition.rate:condition.rate*(Math.abs(y)>1?1:0.25);
}
function entropy(p) {
  return -p.reduce((s,x)=>s+(x>0?x*Math.log(x):0),0);
}
function normalize(weights) {
  const total=weights.reduce((s,x)=>s+x,0);
  return total>0?weights.map(x=>x/total):[1/3,1/3,1/3];
}
function posteriorAfter(posterior,x,y,condition,cache) {
  const likelihood=HYPOTHESES.map((h,i)=>{
    const params=model(h,x);
    if(y===null) return cache.missingByDose[x][i];
    return pdf(y,params)*(1-missingProbability(y,condition));
  });
  const logWeights=posterior.map((p,i)=>Math.log(Math.max(p,1e-300))+Math.log(Math.max(likelihood[i],1e-300)));
  const maxLogWeight=Math.max(...logWeights);
  return normalize(logWeights.map(value=>Math.exp(Math.max(-690,value-maxLogWeight))));
}
function makeLikelihoodCache(condition) {
  const ys=[];
  for(let y=GRID_MIN;y<=GRID_MAX+1e-9;y+=GRID_STEP) ys.push(Number(y.toFixed(8)));
  const byDose={};
  const missingByDose={};
  for(const x of CANDIDATE_DOSES) {
    byDose[x]=HYPOTHESES.map(h=>ys.map(y=>pdf(y,model(h,x))*(1-missingProbability(y,condition))*GRID_STEP));
    missingByDose[x]=HYPOTHESES.map(h=>ys.reduce((s,y)=>s+pdf(y,model(h,x))*missingProbability(y,condition)*GRID_STEP,0));
  }
  return {ys,byDose,missingByDose};
}
function expectedInformationGain(posterior,x,cache) {
  const current=entropy(posterior);
  let expectedPosteriorEntropy=0;
  const likelihoods=cache.byDose[x];
  for(let k=0;k<cache.ys.length;k++) {
    const masses=HYPOTHESES.map((_,i)=>posterior[i]*likelihoods[i][k]);
    const probability=masses.reduce((s,v)=>s+v,0);
    if(probability>0) expectedPosteriorEntropy+=probability*entropy(normalize(masses));
  }
  const missingMasses=HYPOTHESES.map((_,i)=>posterior[i]*cache.missingByDose[x][i]);
  const missingProbability=missingMasses.reduce((s,v)=>s+v,0);
  if(missingProbability>0) expectedPosteriorEntropy+=missingProbability*entropy(normalize(missingMasses));
  return current-expectedPosteriorEntropy;
}

export function selectInformationGainIntervention(posterior,condition,rng,cache=makeLikelihoodCache(condition)) {
  if(!Array.isArray(posterior)||posterior.length!==3||posterior.some(x=>!Number.isFinite(x)||x<0))
    throw new TypeError("Posterior must contain three non-negative hypothesis probabilities");
  const scores=CANDIDATE_DOSES.map(x=>({x,expectedInformationGain:expectedInformationGain(posterior,x,cache)}));
  const best=Math.max(...scores.map(s=>s.expectedInformationGain));
  const tied=scores.filter(s=>Math.abs(s.expectedInformationGain-best)<1e-10);
  const selected=tied[Math.floor(rng()*tied.length)];
  return {action:selected.x,scores};
}

function mean(xs){return xs.length?xs.reduce((s,x)=>s+x,0)/xs.length:null;}
function estimateSlope(rows) {
  const valid=rows.filter(r=>r.y!==null);
  if(valid.length<3)return null;
  const mx=mean(valid.map(r=>r.requestedX)),my=mean(valid.map(r=>r.y));
  const denom=valid.reduce((s,r)=>s+(r.requestedX-mx)**2,0);
  return denom>1e-12?valid.reduce((s,r)=>s+(r.requestedX-mx)*(r.y-my),0)/denom:null;
}
function runOne(seed,world,condition,policy) {
  const posterior=[1/3,1/3,1/3],rows=[],actions=[];
  const cache=makeLikelihoodCache(condition);
  const actionRng=makeRng(seed*1000003+WORLDS.indexOf(world)*100003+CONDITIONS.indexOf(condition)*10007+53);
  for(let step=0;step<BAYESIAN_POLICY_BUDGET;step++) {
    const envRng=makeRng(seed*1000003+WORLDS.indexOf(world)*100003+CONDITIONS.indexOf(condition)*10007+step*97+11);
    const selection=policy==="bayesian-information-gain"
      ?selectInformationGainIntervention(posterior,condition,actionRng,cache)
      :{action:CANDIDATE_DOSES[Math.floor(actionRng()*CANDIDATE_DOSES.length)]};
    const row=observeInterventionAtX(envRng,world,selection.action,condition);
    rows.push(row); actions.push(selection.action);
    const updated=posteriorAfter(posterior,selection.action,row.y,condition,cache);
    for(let i=0;i<3;i++) posterior[i]=updated[i];
  }
  const effect=estimateSlope(rows);
  const trueEffect=world==="DIRECT"?1.2:world==="HIDDEN_MEDIATION"?0.96:0;
  const causalProbability=Math.max(0,Math.min(1,posterior[0]+posterior[2]));
  const predicted=causalProbability>=0.5;
  const expected=trueEffect!==0;
  return {policy,seed,world,condition:condition.name,budget:rows.length,
    actions:{minus:actions.filter(x=>x===-1).length,neutral:actions.filter(x=>x===0).length,plus:actions.filter(x=>x===1).length},
    posterior:{direct:posterior[0],latentConfounding:posterior[1],hiddenMediation:posterior[2]},
    causalProbability,expected,status:predicted?"causal-effect-supported":"no-causal-effect-detected",
    correct:predicted===expected,effect,absoluteEffectError:effect===null?null:Math.abs(effect-trueEffect),
    logLoss:-(expected?Math.log(Math.max(1e-12,causalProbability)):Math.log(Math.max(1e-12,1-causalProbability)))};
}
function summarize(rows,policy) {
  const selected=rows.filter(x=>x.policy===policy),answered=selected.filter(x=>x.effect!==null);
  return {policy,cases:selected.length,totalInterventionBudget:selected.reduce((s,x)=>s+x.budget,0),
    perCaseBudget:BAYESIAN_POLICY_BUDGET,accuracy:selected.filter(x=>x.correct).length/selected.length,
    meanAbsoluteEffectError:mean(answered.map(x=>x.absoluteEffectError)),
    meanLogLoss:mean(selected.map(x=>x.logLoss)),
    meanPosteriorCausalProbability:mean(selected.map(x=>x.causalProbability)),
    posteriorCalibration:calibrationMetrics(selected.map(x=>({confidence:x.causalProbability,correct:x.expected}))),
    meanActions:{minus:mean(selected.map(x=>x.actions.minus)),neutral:mean(selected.map(x=>x.actions.neutral)),plus:mean(selected.map(x=>x.actions.plus))}};
}
function pairedSeedInterval(rows) {
  const differences=BAYESIAN_POLICY_SEEDS.map(seed=>{
    const a=rows.filter(x=>x.seed===seed&&x.policy==="random").map(x=>x.absoluteEffectError).filter(x=>x!==null);
    const b=rows.filter(x=>x.seed===seed&&x.policy==="bayesian-information-gain").map(x=>x.absoluteEffectError).filter(x=>x!==null);
    return mean(a)-mean(b);
  });
  const m=mean(differences),variance=differences.reduce((s,x)=>s+(x-m)**2,0)/(differences.length-1);
  const se=Math.sqrt(variance/differences.length),critical=1.971956545;
  return {clusterCount:differences.length,meanRandomMinusBayesian:m,standardError:se,
    confidenceInterval95:{lower:m-critical*se,upper:m+critical*se},perSeedDifferences:differences};
}

export function runBayesianInformationGainComparison() {
  const cases=[];
  for(const condition of CONDITIONS)for(const world of WORLDS)for(const seed of BAYESIAN_POLICY_SEEDS) {
    cases.push(runOne(seed,world,condition,"random"));
    cases.push(runOne(seed,world,condition,"bayesian-information-gain"));
  }
  const random=summarize(cases,"random"),bayesian=summarize(cases,"bayesian-information-gain");
  return {design:{hypotheses:HYPOTHESES,candidateDoses:CANDIDATE_DOSES,noiseModel:{
      DIRECT:{mean:"1.2*x",sd:0.35},LATENT_CONFOUNDING:{mean:0,sd:"sqrt(1.2^2+0.35^2)"},
      HIDDEN_MEDIATION:{mean:"0.96*x",sd:"sqrt(0.24^2+0.35^2)"}},
    missingnessIncluded:true,posteriorInputs:"learner-visible assigned dose and observed/missing outcome only",
    entropyGrid:{min:GRID_MIN,max:GRID_MAX,step:GRID_STEP}},
    equalBudget:random.totalInterventionBudget===bayesian.totalInterventionBudget&&random.perCaseBudget===bayesian.perCaseBudget,
    random,bayesian,pairedSeedClusterEffectError:pairedSeedInterval(cases),cases};
}

if(import.meta.url===`file://${process.argv[1]}`) console.log(JSON.stringify(runBayesianInformationGainComparison(),null,2));
