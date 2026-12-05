import { readFileSync } from "node:fs";

export const ACTIONS=["compute","memory","communication","coordination","maintenance"];
const BASE=[[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.12]];
const COST=[1,1.05,1.25,1.15,.7];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
export function contextAt(epoch,phaseLength=60){return Math.floor(epoch/phaseLength)%3;}
function validate(o){
 const c={population:100,epochs:360,phaseLength:60,seed:16029,noise:.035,priorStd:.12,explorationRate:.2,informationWeight:.08,energyBudget:360,environment:"stationary",...o};
 if(!Number.isInteger(c.population)||c.population<1)throw Error("population must be a positive integer");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*3)throw Error("epochs must cover three contexts");
 if(!Number.isFinite(c.noise)||c.noise<=0||c.noise>.25||!Number.isFinite(c.priorStd)||c.priorStd<=0)throw Error("invalid noise or prior");
 if(!Number.isFinite(c.explorationRate)||c.explorationRate<0||c.explorationRate>1||!Number.isFinite(c.informationWeight)||c.informationWeight<0)throw Error("invalid exploration settings");
 if(!["stationary","context_shift","high_noise"].includes(c.environment??"stationary"))throw Error("invalid environment");
 if(!Number.isFinite(c.energyBudget)||c.energyBudget<=0)throw Error("energyBudget must be positive");
 return c;
}
function target(ctx,action,environment){
 const base=BASE[ctx][action];
 if(environment==="context_shift"&&ctx===1)return BASE[ctx][(action+2)%5];
 return base;
}
function sigma(c){return c.environment==="high_noise"?Math.max(c.noise,.11):c.noise;}
function makeCell(id,c,r){
 const capability=Array.from({length:5},()=>.8+r()*.4);
 return {id,capability,counts:Array.from({length:3},()=>Array(5).fill(0)),
  means:Array.from({length:3},()=>Array(5).fill(.2)),m2:Array.from({length:3},()=>Array(5).fill(0)),
  budget:c.energyBudget,spent:0,observations:0,explorationObservations:0,regret:0,reward:0,
  informationGain:0,correctSelections:0,selections:0,stoppedAt:null};
}
function posteriorVariance(cell,ctx,a,c){
 const n=cell.counts[ctx][a],prior=c.priorStd*c.priorStd,noise=sigma(c)**2;
 return 1/(1/prior+n/noise);
}
function infoGain(cell,ctx,a,c){
 const before=posteriorVariance(cell,ctx,a,c);
 const after=1/(1/before+1/(sigma(c)**2));
 return Math.max(0,.5*Math.log(before/after));
}
function chooseBest(cell,ctx){
 let best=0;for(let a=1;a<5;a++)if(cell.means[ctx][a]>cell.means[ctx][best])best=a;
 return best;
}
function chooseAction(cell,ctx,policy,c,r){
 const counts=cell.counts[ctx],means=cell.means[ctx],unseen=counts.findIndex(n=>n===0);
 if(policy==="random")return Math.floor(r()*5);
 if(policy==="fixed_exploration"){
  if(r()<c.explorationRate)return Math.floor(r()*5);
  return chooseBest(cell,ctx);
 }
 if(policy==="uncertainty"){
  const maxN=Math.max(...counts);
  if(r()<c.explorationRate||maxN<2){
   let best=0;for(let a=1;a<5;a++)if(posteriorVariance(cell,ctx,a,c)>posteriorVariance(cell,ctx,best,c))best=a;
   return best;
  }
  return chooseBest(cell,ctx);
 }
 if(policy==="information_gain"||policy==="cost_aware_information_gain"){
  if(r()<c.explorationRate){
   let best=0,score=-Infinity;
   for(let a=0;a<5;a++){
    const value=infoGain(cell,ctx,a,c)*(policy==="cost_aware_information_gain"?1/COST[a]:1);
    if(value>score){score=value;best=a;}
   }
   return best;
  }
  return chooseBest(cell,ctx);
 }
 throw Error("invalid policy");
}
function update(cell,ctx,a,value){
 const n=++cell.counts[ctx][a],delta=value-cell.means[ctx][a];
 cell.means[ctx][a]+=delta/n;cell.m2[ctx][a]+=delta*(value-cell.means[ctx][a]);
}
export function runExperiment(options={}){
 const c=validate(options),policy=c.policy??"information_gain";
 if(!["random","fixed_exploration","uncertainty","information_gain","cost_aware_information_gain"].includes(policy))throw Error("invalid policy");
 const r=rng(c.seed+1601),noise=rng(c.seed+1613),cells=Array.from({length:c.population},(_,i)=>makeCell(i,c,r));
 const rewards=[],regrets=[],information=[],costs=[],correct=[];
 for(let epoch=0;epoch<c.epochs;epoch++){
  const ctx=contextAt(epoch,c.phaseLength);
  for(const cell of cells){
   if(cell.budget+1e-9<Math.min(...COST)){continue;}
   const action=chooseAction(cell,ctx,policy,c,r),cost=COST[action];
   if(cell.budget+1e-9<cost)continue;
   const trueValues=Array.from({length:5},(_,a)=>target(ctx,a,c.environment)*cell.capability[a]);
   const best=trueValues.indexOf(Math.max(...trueValues)),value=trueValues[action];
   const observed=clamp(value+(noise()-.5)*2*sigma(c));
   const gain=infoGain(cell,ctx,action,c);
   cell.budget-=cost;cell.spent+=cost;cell.observations++;cell.reward+=value;
   cell.regret+=trueValues[best]-value;cell.informationGain+=gain;
   cell.selections++;if(action===best)cell.correctSelections++;
   if(cell.counts[ctx][action]===0||action!==chooseBest(cell,ctx))cell.explorationObservations++;
   update(cell,ctx,action,observed);
   rewards.push(value);regrets.push(trueValues[best]-value);information.push(gain);costs.push(cost);correct.push(action===best?1:0);
   if(cell.budget<Math.min(...COST))cell.stoppedAt=epoch;
  }
 }
 const totalBudget=c.population*c.energyBudget;
 return {experiment:"E002.16 active information acquisition and curiosity",policy,environment:c.environment,seed:c.seed,
  meanReward:mean(rewards),meanRegret:mean(regrets),optimalActionRate:mean(correct),
  observations:rewards.length,observationsPerCell:mean(cells.map(x=>x.observations)),
  budgetUsed:cells.reduce((s,x)=>s+x.spent,0),budgetUtilization:cells.reduce((s,x)=>s+x.spent,0)/totalBudget,
  meanCost:mean(costs),totalInformationGain:information.reduce((s,x)=>s+x,0),
  informationGainPerCost:information.reduce((s,x)=>s+x,0)/Math.max(1,cells.reduce((s,x)=>s+x.spent,0)),
  meanInformationGainPerObservation:mean(information),explorationObservations:cells.reduce((s,x)=>s+x.explorationObservations,0),
  meanRegretPerCell:mean(cells.map(x=>x.regret)),stoppedCells:cells.filter(x=>x.stoppedAt!==null).length,
  contextResults:[0,1,2].map(ctx=>({context:ctx,meanReward:mean(cells.map(x=>x.rewardByContext?.[ctx]??0)),observations:cells.reduce((s,x)=>s+x.counts[ctx].reduce((a,b)=>a+b,0),0)}))};
}
export function runSuite(options={}){
 return ["random","fixed_exploration","uncertainty","information_gain","cost_aware_information_gain"].map(policy=>runExperiment({...options,policy}));
}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>16029+i),environments=["stationary","context_shift","high_noise"],...options}={}){
 const policies=["random","fixed_exploration","uncertainty","information_gain","cost_aware_information_gain"],results=[];
 for(const environment of environments){
  const runs=policies.map(policy=>({policy,values:seeds.map(seed=>runExperiment({...options,seed,environment,policy}))}));
  const baseline=runs.find(x=>x.policy==="fixed_exploration").values;
  results.push({environment,policies:runs.map(({policy,values})=>{
   const avg=k=>mean(values.map(x=>x[k])),delta=values.map((x,i)=>x.meanReward-baseline[i].meanReward);
   return {policy,runs:values.length,meanReward:avg("meanReward"),meanRegret:avg("meanRegret"),
    optimalActionRate:avg("optimalActionRate"),observations:avg("observations"),budgetUtilization:avg("budgetUtilization"),
    informationGainPerCost:avg("informationGainPerCost"),meanInformationGainPerObservation:avg("meanInformationGainPerObservation"),
    pairedDeltaVsFixed:mean(delta),pairedDeltaStdDev:Math.sqrt(mean(delta.map(x=>(x-mean(delta))**2)))};
  })});
 }
 return {experiment:"E002.16 active information acquisition and curiosity",seeds,results};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
 console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>16029+i)})},null,2));
}
