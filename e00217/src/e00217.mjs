import { readFileSync } from "node:fs";

export const ACTIONS=["compute","memory","communication","coordination","maintenance"];
const BASE=[[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.10]];
const COST=[1,1.05,1.25,1.15,.7];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function normal(r){const u=Math.max(1e-12,r()),v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
export function contextAt(epoch,phaseLength=60){return Math.floor(epoch/phaseLength)%3;}
function validate(o){
 const c={population:100,epochs:360,phaseLength:60,seed:17029,noise:.035,priorStd:.12,explorationRate:.2,
  voiSamples:8,voiThreshold:.0005,voiCostWeight:.0008,ucbBeta:.10,energyBudget:360,environment:"stationary",...o};
 if(!Number.isInteger(c.population)||c.population<1)throw Error("population must be a positive integer");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*3)throw Error("epochs must cover three contexts");
 if(!Number.isFinite(c.noise)||c.noise<=0||c.noise>.25||!Number.isFinite(c.priorStd)||c.priorStd<=0)throw Error("invalid noise or prior");
 if(!Number.isFinite(c.explorationRate)||c.explorationRate<0||c.explorationRate>1)throw Error("invalid exploration rate");
 if(!Number.isInteger(c.voiSamples)||c.voiSamples<4||c.voiSamples>64||!Number.isFinite(c.voiThreshold)||c.voiThreshold<0||!Number.isFinite(c.voiCostWeight)||c.voiCostWeight<0||!Number.isFinite(c.ucbBeta)||c.ucbBeta<0)throw Error("invalid value-of-information settings");
 if(!["stationary","context_shift","high_noise"].includes(c.environment))throw Error("invalid environment");
 if(!Number.isFinite(c.energyBudget)||c.energyBudget<=0)throw Error("energyBudget must be positive");
 return c;
}
function target(ctx,action,environment){
 if(environment==="context_shift"&&ctx===1)return BASE[ctx][(action+2)%5];
 return BASE[ctx][action];
}
function sigma(c){return c.environment==="high_noise"?Math.max(c.noise,.11):c.noise;}
function makeCell(id,c,r){
 const capability=Array.from({length:5},()=>.8+r()*.4);
 return {id,capability,counts:Array.from({length:3},()=>Array(5).fill(0)),
  means:Array.from({length:3},()=>Array(5).fill(.2)),budget:c.energyBudget,spent:0,observations:0,
  regret:0,reward:0,decisions:0,explorationDecisions:0,voiDecisions:0,stoppedAt:null};
}
function posteriorVariance(cell,ctx,a,c){const n=cell.counts[ctx][a],p=c.priorStd**2,s=sigma(c)**2;return 1/(1/p+n/s);}
function bestAction(cell,ctx){let best=0;for(let a=1;a<5;a++)if(cell.means[ctx][a]>cell.means[ctx][best])best=a;return best;}
function expectedValueOfSample(cell,ctx,action,c,r){
 const variance=posteriorVariance(cell,ctx,action,c),noise=sigma(c)**2;
 const gain=variance/(variance+noise),postVariance=variance*(1-gain);
 const currentBest=Math.max(...cell.means[ctx]);
 let expected=0;
 for(let i=0;i<c.voiSamples;i++){
  const predictiveSd=Math.sqrt(variance+noise),sample=cell.means[ctx][action]+predictiveSd*normal(r);
  const hypotheticalMean=cell.means[ctx][action]+gain*(sample-cell.means[ctx][action]);
  let best=-Infinity;
  for(let a=0;a<5;a++){
   const m=a===action?hypotheticalMean:cell.means[ctx][a];
   // A small posterior-uncertainty correction prevents noisy sample means from being treated as certainty.
   const v=a===action?postVariance:posteriorVariance(cell,ctx,a,c);
   best=Math.max(best,m+.12*Math.sqrt(v));
  }
  expected+=best;
 }
 return Math.max(0,expected/c.voiSamples-currentBest);
}
function chooseAction(cell,ctx,policy,c,r){
 const means=cell.means[ctx];
 if(policy==="random")return {action:Math.floor(r()*5),voi:0,explore:true};
 if(policy==="fixed_exploration"&&r()<c.explorationRate)return {action:Math.floor(r()*5),voi:0,explore:true};
 if(policy==="ucb"){
  let best=0,score=-Infinity;
  for(let a=0;a<5;a++){const scoreA=means[a]+c.ucbBeta*Math.sqrt(posteriorVariance(cell,ctx,a,c));if(scoreA>score){score=scoreA;best=a;}}
  return {action:best,voi:0,explore:cell.counts[ctx][best]===0};
 }
 if(policy==="fixed_exploration"||policy==="value_of_information"||policy==="cost_aware_voi"||policy==="thresholded_voi"){
  if(policy!=="fixed_exploration"){
   let best=0,bestValue=-Infinity,bestRaw=0;
   for(let a=0;a<5;a++){
    const raw=expectedValueOfSample(cell,ctx,a,c,r);
    const value=policy==="cost_aware_voi"?raw/COST[a]-c.voiCostWeight* COST[a]:raw;
    if(value>bestValue){bestValue=value;best=a;bestRaw=raw;}
   }
   const threshold=policy==="thresholded_voi"?c.voiThreshold:0;
   if(bestValue>threshold)return {action:best,voi:bestRaw,explore:true};
  }
  return {action:bestAction(cell,ctx),voi:0,explore:false};
 }
 throw Error("invalid policy");
}
function update(cell,ctx,a,value){const n=++cell.counts[ctx][a];cell.means[ctx][a]+=(value-cell.means[ctx][a])/n;}
export function runExperiment(options={}){
 const c=validate(options),policy=c.policy??"value_of_information";
 const policies=["random","fixed_exploration","ucb","value_of_information","cost_aware_voi","thresholded_voi"];
 if(!policies.includes(policy))throw Error("invalid policy");
 const r=rng(c.seed+1701),noise=rng(c.seed+1713),cells=Array.from({length:c.population},(_,i)=>makeCell(i,c,r));
 const rewards=[],regrets=[],correct=[],voiValues=[],costs=[];
 for(let epoch=0;epoch<c.epochs;epoch++){
  const ctx=contextAt(epoch,c.phaseLength);
  for(const cell of cells){
   if(cell.budget+1e-9<Math.min(...COST))continue;
   const choice=chooseAction(cell,ctx,policy,c,r),action=choice.action,cost=COST[action];
   if(cell.budget+1e-9<cost)continue;
   const trueValues=Array.from({length:5},(_,a)=>target(ctx,a,c.environment)*cell.capability[a]);
   const best=trueValues.indexOf(Math.max(...trueValues)),value=trueValues[action];
   const observed=clamp(value+(noise()-.5)*2*sigma(c));
   cell.budget-=cost;cell.spent+=cost;cell.observations++;cell.reward+=value;
   cell.regret+=trueValues[best]-value;cell.decisions++;
   if(choice.explore)cell.explorationDecisions++;
   if(choice.voi>0)cell.voiDecisions++;
   update(cell,ctx,action,observed);
   rewards.push(value);regrets.push(trueValues[best]-value);correct.push(action===best?1:0);voiValues.push(choice.voi);costs.push(cost);
   if(cell.budget<Math.min(...COST))cell.stoppedAt=epoch;
  }
 }
 const spent=cells.reduce((s,x)=>s+x.spent,0),totalBudget=c.population*c.energyBudget;
 return {experiment:"E002.17 value-of-information learning",policy,environment:c.environment,seed:c.seed,
  meanReward:mean(rewards),meanRegret:mean(regrets),optimalActionRate:mean(correct),observations:rewards.length,
  observationsPerCell:mean(cells.map(x=>x.observations)),budgetUsed:spent,budgetUtilization:spent/totalBudget,
  meanCost:mean(costs),meanEstimatedValueOfInformation:mean(voiValues),voiDrivenDecisions:cells.reduce((s,x)=>s+x.voiDecisions,0),
  explorationDecisions:cells.reduce((s,x)=>s+x.explorationDecisions,0),meanRegretPerCell:mean(cells.map(x=>x.regret)),
  stoppedCells:cells.filter(x=>x.stoppedAt!==null).length};
}
export function runSuite(options={}){
 return ["random","fixed_exploration","ucb","value_of_information","cost_aware_voi","thresholded_voi"].map(policy=>runExperiment({...options,policy}));
}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>17029+i),environments=["stationary","context_shift","high_noise"],...options}={}){
 const policies=["random","fixed_exploration","ucb","value_of_information","cost_aware_voi","thresholded_voi"],results=[];
 for(const environment of environments){
  const runs=policies.map(policy=>({policy,values:seeds.map(seed=>runExperiment({...options,seed,environment,policy}))}));
  const baseline=runs.find(x=>x.policy==="fixed_exploration").values;
  results.push({environment,policies:runs.map(({policy,values})=>{
   const avg=k=>mean(values.map(x=>x[k])),delta=values.map((x,i)=>x.meanReward-baseline[i].meanReward);
   return {policy,runs:values.length,meanReward:avg("meanReward"),meanRegret:avg("meanRegret"),
    optimalActionRate:avg("optimalActionRate"),observations:avg("observations"),budgetUtilization:avg("budgetUtilization"),
    meanEstimatedValueOfInformation:avg("meanEstimatedValueOfInformation"),voiDrivenDecisions:avg("voiDrivenDecisions"),
    pairedDeltaVsFixed:mean(delta),pairedDeltaStdDev:Math.sqrt(mean(delta.map(x=>(x-mean(delta))**2)))};
  })});
 }
 return {experiment:"E002.17 value-of-information learning",seeds,results};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
 const environments=cfg.environments??["stationary","context_shift","high_noise"];
 console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,environments,seeds:Array.from({length:25},(_,i)=>17029+i)})},null,2));
}
