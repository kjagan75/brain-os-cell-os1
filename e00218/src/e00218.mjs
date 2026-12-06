import { readFileSync } from "node:fs";

export const ACTIONS=["compute","memory","communication","coordination","maintenance"];
const BASE=[[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]];
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function normal(r){const u=Math.max(1e-12,r()),v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
export function contextAt(epoch,phaseLength=60){return Math.floor(epoch/phaseLength)%3;}
export function visitAt(epoch,phaseLength=60){return Math.floor(epoch/(phaseLength*3));}
export function demandAt(ctx,visit=0,environment="stationary"){
 const base=BASE[ctx%3];
 if(environment==="context_shift"&&visit>=1&&ctx===1)return base.map((_,a)=>base[(a+2)%5]);
 return [...base];
}
function validate(o){
 const c={population:100,epochs:360,phaseLength:60,seed:18029,noise:.035,priorStd:.12,environment:"stationary",
  explorationRate:.2,ucbBeta:.10,mcSamples:24,futureHorizon:18,discount:.92,
  opportunityCostWeight:1,informationCost:.0005,acquisitionRiskWeight:.35,
  environments:["stationary","context_shift","high_noise"],...o};
 if(!Number.isInteger(c.population)||c.population<1)throw Error("population must be a positive integer");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*3)throw Error("epochs must cover three contexts");
 if(!Number.isFinite(c.noise)||c.noise<=0||c.noise>.25||!Number.isFinite(c.priorStd)||c.priorStd<=0)throw Error("invalid noise or prior");
 if(!Number.isFinite(c.explorationRate)||c.explorationRate<0||c.explorationRate>1||!Number.isFinite(c.ucbBeta)||c.ucbBeta<0)throw Error("invalid exploration settings");
 if(!Number.isInteger(c.mcSamples)||c.mcSamples<4||c.mcSamples>128||!Number.isInteger(c.futureHorizon)||c.futureHorizon<1||c.futureHorizon>100)throw Error("invalid acquisition horizon or sample count");
 if(!Number.isFinite(c.discount)||c.discount<=0||c.discount>1||!Number.isFinite(c.opportunityCostWeight)||c.opportunityCostWeight<0||!Number.isFinite(c.informationCost)||c.informationCost<0||!Number.isFinite(c.acquisitionRiskWeight)||c.acquisitionRiskWeight<0||c.acquisitionRiskWeight>2)throw Error("invalid acquisition cost or risk settings");
 if(!["stationary","context_shift","high_noise"].includes(c.environment))throw Error("invalid environment");
 return c;
}
function sigma(c){return c.environment==="high_noise"?Math.max(c.noise,.11):c.noise;}
function makeStats(){return {counts:Array(5).fill(0),means:Array(5).fill(.2)};}
function makeCell(id,c,r){return {id,capability:Array.from({length:5},()=>.65+r()*.35),
 stats:Array.from({length:3},makeStats),reward:0,regret:0,observations:0,acquisitions:0,
 changedBest:0,acquisitionChangedBest:0,changedTo:Array(5).fill(0),candidateEvaluations:0,positiveValueDecisions:0,
 beneficialAcquisitionChanges:0,harmfulAcquisitionChanges:0,unchangedAccuracyAcquisitionChanges:0,
 beneficialRetentionEvaluated:0,beneficialChangesRetained:0,beneficialChangesLost:0,pendingBeneficial:Array(3).fill(null),
 adaptiveState:Array.from({length:3},()=>({samples:0,absoluteError:0,signedError:0})),
 totalEstimatedNetValue:0,totalRiskPenalty:0,totalAdaptiveRiskWeight:0,totalAdaptiveHorizon:0,totalAdaptiveNoiseIndex:0,totalAdaptiveDriftIndex:0,adaptiveDecisionCount:0,adaptiveAcquisitionCount:0,totalAdaptiveRiskWeightAtAcquisition:0,totalAdaptiveHorizonAtAcquisition:0,totalAdaptiveNoiseIndexAtAcquisition:0,totalAdaptiveDriftIndexAtAcquisition:0,stopped: false};}
function trueValues(cell,ctx,visit,c){return demandAt(ctx,visit,c.environment).map((v,a)=>v*cell.capability[a]);}
function posterior(stats,a,c){
 const n=stats.counts[a],prior=c.priorStd**2,noise=sigma(c)**2;
 const variance=1/(1/prior+n/noise);
 const meanValue=n?stats.means[a]:.2;
 return {mean:meanValue,variance};
}
function bestAction(stats){let best=0;for(let a=1;a<5;a++)if(stats.means[a]>stats.means[best])best=a;return best;}
function isOptimalAction(action,values){const optimum=Math.max(...values);return values[action]>=optimum-1e-12;}
function normalCdf(x){const z=Math.abs(x),t=1/(1+.2316419*z),d=.3989422804014327*Math.exp(-z*z/2),p=1-d*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?p:1-p;}
function expectedShortfallBelow(threshold,mu,variance){const sd=Math.sqrt(Math.max(variance,1e-15)),z=(threshold-mu)/sd;return (threshold-mu)*normalCdf(z)+sd*.3989422804014327*Math.exp(-z*z/2);}
function update(stats,a,value){const n=++stats.counts[a];stats.means[a]+=(value-stats.means[a])/n;}
function acquisitionValue(stats,candidate,c,r,remaining,includeOpportunityCost=true){
 const before=bestAction(stats),bestMean=stats.means[before],p=posterior(stats,candidate,c);
 const obsVariance=p.variance+sigma(c)**2;
 const gain=p.variance/obsVariance,postVariance=p.variance*(1-gain);
 const simulationStd=Math.sqrt(obsVariance),sampleCount=c.mcSamples;
 let expectedBest=0,switchProbability=0;
 for(let i=0;i<sampleCount;i++){
  const simulated=p.mean+simulationStd*normal(r);
  const updatedMean=p.mean+gain*(simulated-p.mean);
  let nextBest=bestMean,nextAction=before;
  if(updatedMean>nextBest){nextBest=updatedMean;nextAction=candidate;}
  expectedBest+=nextBest;
  if(nextAction!==before)switchProbability++;
 }
 const expectedDecisionGain=Math.max(0,expectedBest/sampleCount-bestMean);
 const horizon=Math.min(remaining,c.futureHorizon);
 const horizonValue=expectedDecisionGain*(c.discount===1?horizon:(1-Math.pow(c.discount,horizon))/(1-c.discount));
 const immediateOpportunity=Math.max(0,bestMean-p.mean);
 const netValue=horizonValue-(includeOpportunityCost?c.opportunityCostWeight*immediateOpportunity:0)-c.informationCost;
 return {netValue,expectedDecisionGain,switchProbability:switchProbability/sampleCount,posterior:p,
  immediateOpportunity,horizonValue,postVariance};
}
function choose(stats,policy,c,r,remaining,adaptiveState){
 if(policy==="random")return {action:Math.floor(r()*5),acquire:false,netValue:0,switchProbability:0};
 if(policy==="fixed_exploration"){
  if(r()<c.explorationRate)return {action:Math.floor(r()*5),acquire:true,netValue:0,switchProbability:0};
  return {action:bestAction(stats),acquire:false,netValue:0,switchProbability:0};
 }
 if(policy==="ucb"){
  const total=stats.counts.reduce((s,x)=>s+x,0)+1;
  for(let a=0;a<5;a++)if(stats.counts[a]===0)return {action:a,acquire:true,netValue:0,switchProbability:0};
  let action=0,score=-Infinity;
  for(let a=0;a<5;a++){const p=posterior(stats,a,c),s=p.mean+c.ucbBeta*Math.sqrt(p.variance*Math.log(total+1));if(s>score){score=s;action=a;}}
  return {action,acquire:action!==bestAction(stats),netValue:0,switchProbability:0};
 }
 const incumbent=bestAction(stats);
 const adaptive=["adaptive_acquisition","adaptive_horizon_only","adaptive_risk_only"].includes(policy);
 if(policy==="selective_acquisition"||policy==="selective_no_opportunity_cost"||policy==="selective_risk_aware"||adaptive){
  const adaptiveNoiseIndex=adaptive&&adaptiveState.samples>=5?clamp(adaptiveState.absoluteError/(c.noise*0.8)-1,0,1):0;
  const adaptiveDriftIndex=adaptive&&adaptiveState.samples>=5?clamp(Math.abs(adaptiveState.signedError)/(c.noise*1.5),0,1):0;
  const useAdaptiveHorizon=policy==="adaptive_acquisition"||policy==="adaptive_horizon_only";
  const useAdaptiveRisk=policy==="adaptive_acquisition"||policy==="adaptive_risk_only";
  const adaptiveHorizon=useAdaptiveHorizon?Math.min(100,Math.ceil(c.futureHorizon*clamp(1+0.5*adaptiveDriftIndex,1,1.5))):c.futureHorizon;
  const adaptiveRiskWeight=useAdaptiveRisk?c.acquisitionRiskWeight*clamp(1+1.25*adaptiveNoiseIndex-0.5*adaptiveDriftIndex,0.5,2):c.acquisitionRiskWeight;
  const diagnostics=adaptive?{adaptiveRiskWeight,adaptiveHorizon,adaptiveNoiseIndex,adaptiveDriftIndex}:{};
  const acquisitionConfig=adaptive?{...c,futureHorizon:adaptiveHorizon}:c;
  let candidate=null;
  const riskHorizon=Math.min(remaining,adaptive?adaptiveHorizon:c.futureHorizon);
  const riskAnnuity=c.discount===1?riskHorizon:(1-Math.pow(c.discount,riskHorizon))/(1-c.discount);
  const incumbentMean=stats.means[incumbent];
  for(let a=0;a<5;a++)if(a!==incumbent){
   const value=acquisitionValue(stats,a,acquisitionConfig,r,remaining,policy!=="selective_no_opportunity_cost");
   if(policy==="selective_risk_aware"||adaptive){
    const p=value.posterior;
    value.expectedShortfall=expectedShortfallBelow(incumbentMean,p.mean,p.variance);
    const riskWeight=adaptive?adaptiveRiskWeight:c.acquisitionRiskWeight;
    value.riskPenalty=riskWeight*value.expectedShortfall*riskAnnuity;
    value.netValue-=value.riskPenalty;
   }
   if(!candidate||value.netValue>candidate.value.netValue)candidate={action:a,value};
  }
  if(candidate&&candidate.value.netValue>0)return {action:candidate.action,acquire:true,...candidate.value,...diagnostics};
  return {action:incumbent,acquire:false,netValue:candidate?.value.netValue??0,switchProbability:0,...diagnostics};
 }
 throw Error("invalid policy");
}
function runOne(c,policy,seed){
 const r=rng(seed+1801),noise=rng(seed+1811),cells=Array.from({length:c.population},(_,i)=>makeCell(i,c,r));
 let rewardTotal=0,regretTotal=0,optimalTotal=0,decisionCount=0;
 for(let epoch=0;epoch<c.epochs;epoch++){
  const ctx=contextAt(epoch,c.phaseLength),visit=visitAt(epoch,c.phaseLength),remaining=c.epochs-epoch-1;
  for(const cell of cells){
   const stats=cell.stats[ctx],before=bestAction(stats),values=trueValues(cell,ctx,visit,c);
   const pending=cell.pendingBeneficial[ctx];
   if(pending&&pending.expectedVisit===visit){cell.beneficialRetentionEvaluated++;if(isOptimalAction(before,values))cell.beneficialChangesRetained++;else cell.beneficialChangesLost++;cell.pendingBeneficial[ctx]=null;}
   const adaptiveState=cell.adaptiveState[ctx];
   const choice=choose(stats,policy,c,r,remaining,adaptiveState);
   const oracle=Math.max(...values),actual=values[choice.action];
   const predicted=stats.means[choice.action];
   const observed=clamp(actual+(noise()-.5)*2*sigma(c));
   cell.reward+=actual;cell.regret+=oracle-actual;cell.observations++;
   rewardTotal+=actual;regretTotal+=oracle-actual;optimalTotal+=Math.abs(actual-oracle)<1e-12?1:0;decisionCount++;
   if(choice.acquire)cell.acquisitions++;
   if(choice.netValue>0)cell.positiveValueDecisions++;
   cell.totalEstimatedNetValue+=choice.netValue;cell.totalRiskPenalty+=choice.riskPenalty??0;
   if(["adaptive_acquisition","adaptive_horizon_only","adaptive_risk_only"].includes(policy)){
    cell.adaptiveDecisionCount++;
    cell.totalAdaptiveRiskWeight+=choice.adaptiveRiskWeight;
    cell.totalAdaptiveHorizon+=choice.adaptiveHorizon;
    cell.totalAdaptiveNoiseIndex+=choice.adaptiveNoiseIndex;cell.totalAdaptiveDriftIndex+=choice.adaptiveDriftIndex;
    if(choice.acquire){cell.adaptiveAcquisitionCount++;cell.totalAdaptiveRiskWeightAtAcquisition+=choice.adaptiveRiskWeight;cell.totalAdaptiveHorizonAtAcquisition+=choice.adaptiveHorizon;cell.totalAdaptiveNoiseIndexAtAcquisition+=choice.adaptiveNoiseIndex;cell.totalAdaptiveDriftIndexAtAcquisition+=choice.adaptiveDriftIndex;}
    const residual=observed-predicted,alpha=0.1;
    adaptiveState.absoluteError=adaptiveState.samples===0?Math.abs(residual):alpha*Math.abs(residual)+(1-alpha)*adaptiveState.absoluteError;
    adaptiveState.signedError=adaptiveState.samples===0?residual:alpha*residual+(1-alpha)*adaptiveState.signedError;
    adaptiveState.samples++;
   }
   cell.candidateEvaluations+=policy.startsWith("selective")||policy.startsWith("adaptive_")?4:0;
   update(stats,choice.action,observed);
   const after=bestAction(stats);
   if(after!==before){
    cell.changedBest++;cell.changedTo[after]++;
    if(choice.acquire){
     cell.acquisitionChangedBest++;
     const wasOptimal=isOptimalAction(before,values),isNowOptimal=isOptimalAction(after,values);
     if(!wasOptimal&&isNowOptimal){cell.beneficialAcquisitionChanges++;cell.pendingBeneficial[ctx]={expectedVisit:visit+1};}
     else if(wasOptimal&&!isNowOptimal)cell.harmfulAcquisitionChanges++;
     else cell.unchangedAccuracyAcquisitionChanges++;
    }
   }
  }
 }
 const avg=k=>cells.reduce((sum,cell)=>sum+cell[k],0)/cells.length;
 return {policy,environment:c.environment,seed,meanReward:rewardTotal/decisionCount,meanRegret:regretTotal/decisionCount,
  optimalActionRate:optimalTotal/decisionCount,
  observations:decisionCount,aggregationStrategy:"streaming",retainedObservationHistory:false,observationsPerCell:avg("observations"),acquisitionDecisions:avg("acquisitions"),
  acquisitionRate:avg("observations")?avg("acquisitions")/avg("observations"):0,
  changedBestActionCount:cells.reduce((s,x)=>s+x.changedBest,0),
  acquisitionChangedBestActionCount:cells.reduce((s,x)=>s+x.acquisitionChangedBest,0),
  beneficialAcquisitionChanges:cells.reduce((s,x)=>s+x.beneficialAcquisitionChanges,0),
  harmfulAcquisitionChanges:cells.reduce((s,x)=>s+x.harmfulAcquisitionChanges,0),
  unchangedAccuracyAcquisitionChanges:cells.reduce((s,x)=>s+x.unchangedAccuracyAcquisitionChanges,0),
  beneficialRetentionEvaluated:cells.reduce((s,x)=>s+x.beneficialRetentionEvaluated,0),
  beneficialChangesRetained:cells.reduce((s,x)=>s+x.beneficialChangesRetained,0),
  beneficialChangesLost:cells.reduce((s,x)=>s+x.beneficialChangesLost,0),
  changedBestActionRate:cells.reduce((s,x)=>s+x.acquisitionChangedBest,0)/Math.max(1,cells.reduce((s,x)=>s+x.acquisitions,0)),
  changedToActionCounts:cells.reduce((s,x)=>s.map((v,i)=>v+x.changedTo[i]),Array(5).fill(0)),
  candidateEvaluations:cells.reduce((s,x)=>s+x.candidateEvaluations,0),
  positiveValueDecisions:cells.reduce((s,x)=>s+x.positiveValueDecisions,0),
  meanEstimatedNetValue:avg("totalEstimatedNetValue")/Math.max(1,c.epochs),
  meanRiskPenalty:avg("totalRiskPenalty")/Math.max(1,c.epochs),acquisitionRiskWeight:c.acquisitionRiskWeight,
  adaptiveDecisionCount:cells.reduce((s,x)=>s+x.adaptiveDecisionCount,0),adaptiveAcquisitionCount:cells.reduce((s,x)=>s+x.adaptiveAcquisitionCount,0),
  meanAdaptiveRiskWeight:avg("totalAdaptiveRiskWeight")/Math.max(1,c.epochs),meanAdaptiveHorizon:avg("totalAdaptiveHorizon")/Math.max(1,c.epochs),
  meanAdaptiveNoiseIndex:avg("totalAdaptiveNoiseIndex")/Math.max(1,c.epochs),meanAdaptiveDriftIndex:avg("totalAdaptiveDriftIndex")/Math.max(1,c.epochs),
  meanAdaptiveRiskWeightAtAcquisition:avg("totalAdaptiveRiskWeightAtAcquisition")/Math.max(1,avg("adaptiveAcquisitionCount")),meanAdaptiveHorizonAtAcquisition:avg("totalAdaptiveHorizonAtAcquisition")/Math.max(1,avg("adaptiveAcquisitionCount")),
  meanAdaptiveNoiseIndexAtAcquisition:avg("totalAdaptiveNoiseIndexAtAcquisition")/Math.max(1,avg("adaptiveAcquisitionCount")),meanAdaptiveDriftIndexAtAcquisition:avg("totalAdaptiveDriftIndexAtAcquisition")/Math.max(1,avg("adaptiveAcquisitionCount")),
  totalRegret:cells.reduce((s,x)=>s+x.regret,0)};
}
const POLICIES=["random","fixed_exploration","ucb","selective_acquisition","selective_no_opportunity_cost","selective_risk_aware","adaptive_horizon_only","adaptive_risk_only","adaptive_acquisition"];
export function runExperiment(options={}){
 const c=validate(options),policy=c.policy??"selective_acquisition";
 if(!POLICIES.includes(policy))throw Error("invalid policy");
 return runOne(c,policy,c.seed);
}
export function runSuite(options={}){return POLICIES.map(policy=>runExperiment({...options,policy}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>18029+i),environments=["stationary","context_shift","high_noise"],...options}={}){
 const results=[];
 for(const environment of environments){
  const runs=POLICIES.map(policy=>({policy,values:seeds.map(seed=>runOne(validate({...options,seed,environment}),policy,seed))}));
  const baseline=runs.find(x=>x.policy==="ucb").values;
  const riskAwareBaseline=runs.find(x=>x.policy==="selective_risk_aware").values;
  results.push({environment,policies:runs.map(({policy,values})=>{
   const avg=k=>mean(values.map(x=>x[k])),delta=values.map((x,i)=>x.meanReward-baseline[i].meanReward),riskDelta=values.map((x,i)=>x.meanReward-riskAwareBaseline[i].meanReward);
   return {policy,runs:values.length,meanReward:avg("meanReward"),meanRegret:avg("meanRegret"),
    acquisitionRate:avg("acquisitionRate"),changedBestActionCount:avg("changedBestActionCount"),
    acquisitionChangedBestActionCount:avg("acquisitionChangedBestActionCount"),
    beneficialAcquisitionChanges:avg("beneficialAcquisitionChanges"),
    harmfulAcquisitionChanges:avg("harmfulAcquisitionChanges"),
    unchangedAccuracyAcquisitionChanges:avg("unchangedAccuracyAcquisitionChanges"),
    beneficialRetentionEvaluated:avg("beneficialRetentionEvaluated"),
    beneficialChangesRetained:avg("beneficialChangesRetained"),
    beneficialChangesLost:avg("beneficialChangesLost"),
    changedBestActionRate:avg("changedBestActionRate"),candidateEvaluations:avg("candidateEvaluations"),
    meanRiskPenalty:avg("meanRiskPenalty"),acquisitionRiskWeight:values[0].acquisitionRiskWeight,
    meanAdaptiveRiskWeight:avg("meanAdaptiveRiskWeight"),meanAdaptiveHorizon:avg("meanAdaptiveHorizon"),
    meanAdaptiveNoiseIndex:avg("meanAdaptiveNoiseIndex"),meanAdaptiveDriftIndex:avg("meanAdaptiveDriftIndex"),
    meanAdaptiveRiskWeightAtAcquisition:avg("meanAdaptiveRiskWeightAtAcquisition"),meanAdaptiveHorizonAtAcquisition:avg("meanAdaptiveHorizonAtAcquisition"),
    meanAdaptiveNoiseIndexAtAcquisition:avg("meanAdaptiveNoiseIndexAtAcquisition"),meanAdaptiveDriftIndexAtAcquisition:avg("meanAdaptiveDriftIndexAtAcquisition"),
    adaptiveDecisionCount:avg("adaptiveDecisionCount"),adaptiveAcquisitionCount:avg("adaptiveAcquisitionCount"),
    pairedDeltaVsUcb:mean(delta),pairedDeltaStdDev:Math.sqrt(mean(delta.map(x=>(x-mean(delta))**2))),
    pairedDeltaVsRiskAware:mean(riskDelta),pairedDeltaVsRiskAwareStdDev:Math.sqrt(mean(riskDelta.map(x=>(x-mean(riskDelta))**2))),
    seedResults:values};
  })});
 }
 return {experiment:"E002.18 selective experiment acquisition",seeds,results};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
 console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:50},(_,i)=>18029+i)})},null,2));
}
