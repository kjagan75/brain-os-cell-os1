import { readFileSync } from "node:fs";

export const ACTIONS=["compute","memory","communication","coordination","maintenance"];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const variance=a=>a.length>1?mean(a.map(x=>(x-mean(a))**2)):0;
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
export function contextAt(epoch,phaseLength=60){return Math.floor(epoch/phaseLength)%3;}
export function visitAt(epoch,phaseLength=60){return Math.floor(epoch/(phaseLength*3));}
const BASE=[[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]];
export function demandAt(context,visit=0,environment="drifting_misleading"){
 const base=BASE[context%3];
 if(environment==="stationary"||visit===0)return [...base];
 return base.map((_,a)=>base[(a+4)%5]);
}
function validate(o){
 const c={population:100,epochs:360,phaseLength:60,seed:14029,learningRate:.24,exploration:.12,noise:.025,
 minEvidence:3,validationPairs:3,acceptanceMargin:.008,surpriseThreshold:.075,surpriseStreak:2,earlyBias:.20,
 earlyBiasEpochs:10,environment:"drifting_misleading",...o};
 if(!Number.isInteger(c.population)||c.population<10)throw Error("population must be an integer >= 10");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*6)throw Error("epochs must cover six context windows");
 if(!["random","local_ucb","blind_retention","surprise_revalidation"].includes(c.mode??"surprise_revalidation"))throw Error("invalid mode");
 if(!["stationary","drifting","drifting_misleading"].includes(c.environment))throw Error("invalid environment");
 if(c.noise<0||c.noise>.5||c.learningRate<=0||c.learningRate>1||c.exploration<0||c.exploration>1)throw Error("invalid learning settings");
 if(!Number.isInteger(c.minEvidence)||c.minEvidence<1||!Number.isInteger(c.validationPairs)||c.validationPairs<2||!Number.isInteger(c.surpriseStreak)||c.surpriseStreak<1)throw Error("invalid evidence settings");
 return c;
}
function makeCells(c,r){return Array.from({length:c.population},(_,id)=>({
 id,capability:Array.from({length:5},()=>.65+r()*.35),
 counts:Array.from({length:3},()=>Array(5).fill(0)),q:Array.from({length:3},()=>Array(5).fill(.2)),
 knowledge:Array(3).fill(null),hypothesis:Array(3).fill(null),surprise:Array(3).fill(0),
 generated:0,tested:0,accepted:0,rejected:0,revalidations:0,invalidations:0,staleUses:0,falseAlarms:0,
 reuses:0,adaptationEpochs:[],retained:[],reward:0,regret:0
}));}
function expectedOutcome(cell,ctx,action,visit,environment){return demandAt(ctx,visit,environment)[action]*cell.capability[action];}
function sample(cell,ctx,action,epoch,windowOffset,visit,c,noise){
 const expected=expectedOutcome(cell,ctx,action,visit,c.environment);
 const misleading=c.environment==="drifting_misleading"&&visit===0&&windowOffset<c.earlyBiasEpochs&&action===0?c.earlyBias:0;
 return {expected,value:clamp(expected+misleading+(noise()-.5)*c.noise),misleading:misleading>0};
}
function update(cell,ctx,a,value,c){cell.counts[ctx][a]++;cell.q[ctx][a]+=c.learningRate*(value-cell.q[ctx][a]);}
function chooseUcb(cell,ctx,c,r){
 const counts=cell.counts[ctx],total=counts.reduce((s,x)=>s+x,0)+1;
 for(let a=0;a<5;a++)if(counts[a]===0)return a;
 if(r()<c.exploration)return Math.floor(r()*5);
 let best=0,score=-Infinity;
 for(let a=0;a<5;a++){const v=cell.q[ctx][a]+Math.sqrt(1.7*Math.log(total)/counts[a]);if(v>score){score=v;best=a;}}
 return best;
}
function startHypothesis(cell,ctx,c){
 if(cell.knowledge[ctx]||cell.hypothesis[ctx])return;
 if(cell.counts[ctx].some(n=>n<c.minEvidence))return;
 const order=[0,1,2,3,4].sort((a,b)=>cell.q[ctx][b]-cell.q[ctx][a]);
 cell.hypothesis[ctx]={candidate:order[0],alternative:order[1],candidateValues:[],alternativeValues:[],next:0};
 cell.generated++;
}
function resetContextLearning(cell,ctx){cell.counts[ctx].fill(0);cell.q[ctx].fill(.2);cell.hypothesis[ctx]=null;}
function summarise(mode,c,cells,rows){
 const rewards=rows.flatMap(x=>x.rewards),regrets=rows.flatMap(x=>x.regrets);
 const retained=cells.flatMap(x=>x.retained),accepted=cells.reduce((s,x)=>s+x.accepted,0);
 const phases=[0,1,2].map(ctx=>mean(rows.filter(x=>x.ctx===ctx).flatMap(x=>x.rewards)));
 return {experiment:"E002.14",mode,environment:c.environment,seed:c.seed,meanReward:mean(rewards),meanRegret:mean(regrets),
 phaseMeanReward:phases,phaseMeanRegret:[0,1,2].map(ctx=>mean(rows.filter(x=>x.ctx===ctx).flatMap(x=>x.regrets))),
 hypothesesGenerated:cells.reduce((s,x)=>s+x.generated,0),hypothesesTested:cells.reduce((s,x)=>s+x.tested,0),
 hypothesesAccepted:accepted,hypothesesRejected:cells.reduce((s,x)=>s+x.rejected,0),
 retainedKnowledge:retained.length,knowledgeAccuracy:retained.length?mean(retained.map(k=>k.correct?1:0)):0,
 revalidations:cells.reduce((s,x)=>s+x.revalidations,0),invalidations:cells.reduce((s,x)=>s+x.invalidations,0),
 staleActionUses:cells.reduce((s,x)=>s+x.staleUses,0),falseAlarms:cells.reduce((s,x)=>s+x.falseAlarms,0),
 knowledgeReuses:cells.reduce((s,x)=>s+x.reuses,0),
 meanDetectionEpochs:mean(cells.flatMap(x=>x.adaptationEpochs)),cellsWithKnowledge:cells.filter(x=>x.knowledge.some(Boolean)).length};
}
export function runExperiment(options={}){
 const c=validate(options),mode=c.mode??"surprise_revalidation",r=rng(c.seed+1401),noise=rng(c.seed+1411),cells=makeCells(c,r),rows=[];
 for(let epoch=0;epoch<c.epochs;epoch++){
  const ctx=contextAt(epoch,c.phaseLength),visit=visitAt(epoch,c.phaseLength),windowOffset=epoch%c.phaseLength;
  const rewards=[],regrets=[];
  for(const cell of cells){
   let action;const knowledge=cell.knowledge[ctx],h=cell.hypothesis[ctx];
   if(mode==="random")action=Math.floor(r()*5);
   else if(mode==="blind_retention"&&knowledge){action=knowledge.action;cell.reuses++;}
   else if(mode==="surprise_revalidation"&&knowledge){
    if(cell.surprise[ctx]>=c.surpriseStreak){cell.revalidations++;cell.invalidations++;if(c.environment==="stationary")cell.falseAlarms++;cell.knowledge[ctx]=null;cell.surprise[ctx]=0;resetContextLearning(cell,ctx);cell.adaptationEpochs.push(windowOffset);action=chooseUcb(cell,ctx,c,r);}
    else {action=knowledge.action;cell.reuses++;}
   } else if(h){action=h.next===0?h.candidate:h.alternative;h.next=1-h.next;}
   else action=chooseUcb(cell,ctx,c,r);
   if(mode==="blind_retention"&&knowledge&&visit>0&&expectedOutcome(cell,ctx,action,visit,c.environment)<knowledge.expected-.001)cell.staleUses++;
   const result=sample(cell,ctx,action,epoch,windowOffset,visit,c,noise);
   const oracle=Math.max(...Array.from({length:5},(_,a)=>expectedOutcome(cell,ctx,a,visit,c.environment)));
   const regret=oracle-result.expected;
   rewards.push(result.expected);regrets.push(regret);cell.reward+=result.expected;cell.regret+=regret;
   if(mode!=="random"&&!(mode==="blind_retention"&&knowledge))update(cell,ctx,action,result.value,c);
   if(mode==="surprise_revalidation"&&cell.knowledge[ctx]){
    if(Math.abs(result.value-cell.knowledge[ctx].expected)>c.surpriseThreshold)cell.surprise[ctx]++;else cell.surprise[ctx]=0;
    if(cell.surprise[ctx]>=c.surpriseStreak){/* invalidation occurs before the next action */}
   }
   const activeH=cell.hypothesis[ctx];
   if(activeH&&action===activeH.candidate)activeH.candidateValues.push(result.value);
   else if(activeH&&action===activeH.alternative)activeH.alternativeValues.push(result.value);
   if(activeH&&activeH.candidateValues.length>=c.validationPairs&&activeH.alternativeValues.length>=c.validationPairs){
    cell.tested++;
    const cm=mean(activeH.candidateValues),am=mean(activeH.alternativeValues);
    if(cm>=am+c.acceptanceMargin){
     const oracleAction=Array.from({length:5},(_,a)=>expectedOutcome(cell,ctx,a,visit,c.environment)).indexOf(oracle);
     cell.knowledge[ctx]={action:activeH.candidate,expected:cm,evidence:activeH.candidateValues.length+activeH.alternativeValues.length,
      acceptedVisit:visit,oracleAction,correct:activeH.candidate===oracleAction};
     cell.accepted++;cell.retained.push({correct:activeH.candidate===oracleAction});
    }else cell.rejected++;
    cell.hypothesis[ctx]=null;
   }
   if(!cell.knowledge[ctx]&&!cell.hypothesis[ctx]&&(mode==="blind_retention"||mode==="surprise_revalidation"))startHypothesis(cell,ctx,c);
  }
  rows.push({ctx,visit,rewards,regrets});
 }
 return summarise(mode,c,cells,rows);
}
export function runSuite(options={}){return ["random","local_ucb","blind_retention","surprise_revalidation"].map(mode=>runExperiment({...options,mode}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>14029+i),...options}={}){
 const modes=["random","local_ucb","blind_retention","surprise_revalidation"];
 const environments=["stationary","drifting","drifting_misleading"];
 const results=[];
 for(const environment of environments){
  const conditions=modes.map(mode=>({mode,runs:seeds.map(seed=>runExperiment({...options,seed,environment,mode}))}));
  const baseline=conditions.find(x=>x.mode==="local_ucb").runs;
  results.push({environment,conditions:conditions.map(({mode,runs})=>{
   const avg=k=>mean(runs.map(x=>x[k])),d=runs.map((x,i)=>x.meanReward-baseline[i].meanReward),dm=mean(d);
   return {mode,runs:runs.length,meanReward:avg("meanReward"),meanRegret:avg("meanRegret"),pairedDeltaVsLocalUcb:dm,
    pairedDeltaStdDev:Math.sqrt(variance(d)),hypothesesAccepted:avg("hypothesesAccepted"),retainedKnowledge:avg("retainedKnowledge"),
    knowledgeAccuracy:avg("knowledgeAccuracy"),revalidations:avg("revalidations"),invalidations:avg("invalidations"),
    staleActionUses:avg("staleActionUses"),falseAlarms:avg("falseAlarms"),knowledgeReuses:avg("knowledgeReuses"),
    meanDetectionEpochs:avg("meanDetectionEpochs"),phaseMeanReward:[0,1,2].map(p=>mean(runs.map(x=>x.phaseMeanReward[p])))};
  })});
 }
 return {experiment:"E002.14 stale-knowledge detection and self-correction",seeds,results};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
 console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>14029+i)})},null,2));
}
