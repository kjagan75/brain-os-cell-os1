import { readFileSync } from "node:fs";

export const ACTIONS=["compute","memory","communication","coordination","maintenance"];
const BASE=[[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const variance=a=>a.length>1?mean(a.map(x=>(x-mean(a))**2)):0;
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
export function contextAt(epoch,phaseLength=60){return Math.floor(epoch/phaseLength)%3;}
export function visitAt(epoch,phaseLength=60){return Math.floor(epoch/(phaseLength*3));}
export function demandAt(ctx,visit=0,environment="stationary"){
 const base=BASE[ctx%3];
 const shifted=visit>0&&(environment==="global_shift"||(environment==="isolated_context_shift"&&ctx===1));
 return shifted?base.map((_,a)=>base[(a+4)%5]):[...base];
}
function validate(o){
 const c={population:100,epochs:360,phaseLength:60,seed:15029,learningRate:.22,exploration:.12,noise:.025,burstNoise:.18,cusumAllowance:.75,detectionThreshold:8,environments:["stationary","noisy_stationary","global_shift","isolated_context_shift","transient_noise"],...o};
 if(!Number.isInteger(c.population)||c.population<10)throw Error("population must be an integer >= 10");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*6)throw Error("epochs must cover six context windows");
 if(!["random","local_ucb","blind_memory","selective_revalidation","always_relearn"].includes(c.mode??"selective_revalidation"))throw Error("invalid mode");
 if(!["stationary","noisy_stationary","global_shift","isolated_context_shift","transient_noise"].includes(c.environment??"stationary"))throw Error("invalid environment");
 if(!Number.isFinite(c.noise)||c.noise<=0||c.noise>.25||!Number.isFinite(c.burstNoise)||c.burstNoise<c.noise||c.burstNoise>.5)throw Error("invalid noise settings");
 if(c.learningRate<=0||c.learningRate>1||c.exploration<0||c.exploration>1||c.cusumAllowance<0||c.detectionThreshold<=0)throw Error("invalid learning or detection settings");
 return c;
}
function makeStats(){return {counts:Array(5).fill(0),means:Array(5).fill(.2),m2:Array(5).fill(0)};}
function makeCells(c,r){return Array.from({length:c.population},(_,id)=>({
 id,capability:Array.from({length:5},()=>.65+r()*.35),stats:Array.from({length:3},makeStats),
 knowledge:Array(3).fill(null),cusum:Array(3).fill(0),residualBlocks:Array.from({length:3},()=>[]),lastVisit:Array(3).fill(-1),
 detections:0,falseAlarms:0,contextResets:0,staleUses:0,reuses:0,confidenceSamples:[],
 reward:0,regret:0
}));}
function actualNoise(c,environment,ctx,visit,offset){
 if(environment==="noisy_stationary")return c.burstNoise;
 if(environment==="transient_noise"&&visit===1&&ctx===0&&offset<18)return c.burstNoise;
 return c.noise;
}
function expected(cell,ctx,action,visit,environment){return demandAt(ctx,visit,environment)[action]*cell.capability[action];}
function sample(cell,ctx,action,visit,offset,c,noise){
 const target=expected(cell,ctx,action,visit,c.environment),sigma=actualNoise(c,c.environment,ctx,visit,offset);
 return {target,value:clamp(target+(noise()-.5)*2*sigma)};
}
function update(stats,action,value,c){
 const n=++stats.counts[action],delta=value-stats.means[action];
 stats.means[action]+=delta/n;
 stats.m2[action]+=delta*(value-stats.means[action]);
}
function chooseUcb(stats,c,r){
 const total=stats.counts.reduce((s,x)=>s+x,0)+1;
 for(let a=0;a<5;a++)if(stats.counts[a]===0)return a;
 if(r()<c.exploration)return Math.floor(r()*5);
 let best=0,score=-Infinity;
 for(let a=0;a<5;a++){const scoreA=stats.means[a]+Math.sqrt(1.7*Math.log(total)/stats.counts[a]);if(scoreA>score){score=scoreA;best=a;}}
 return best;
}
function confidenceFor(stats,noise){
 const order=[0,1,2,3,4].sort((a,b)=>stats.means[b]-stats.means[a]),best=order[0],second=order[1];
 const seBest=noise/Math.sqrt(Math.max(1,stats.counts[best])),seSecond=noise/Math.sqrt(Math.max(1,stats.counts[second]));
 const z=(stats.means[best]-stats.means[second])/Math.sqrt(seBest*seBest+seSecond*seSecond+1e-8);
 return {action:best,confidence:1/(1+Math.exp(-1.702*z)),alternative:second,margin:stats.means[best]-stats.means[second]};
}
function resetContext(cell,ctx){cell.stats[ctx]=makeStats();cell.knowledge[ctx]=null;cell.cusum[ctx]=0;cell.residualBlocks[ctx]=[];cell.contextResets++;}
function makeKnowledge(cell,ctx,c,visit){
 const stats=cell.stats[ctx],estimate=confidenceFor(stats,c.noise);
 const oracle=Array.from({length:5},(_,a)=>expected(cell,ctx,a,visit,c.environment));
 const best=oracle.indexOf(Math.max(...oracle));
 cell.knowledge[ctx]={...estimate,expected:stats.means[estimate.action],baselineExpected:expected(cell,ctx,estimate.action,visit,c.environment),counts:[...stats.counts],createdVisit:visit};
 cell.confidenceSamples.push({confidence:estimate.confidence,correct:estimate.action===best?1:0});
}
function calibration(samples){
 if(!samples.length)return {samples:0,expectedConfidence:0,observedAccuracy:0,ece:0,bins:[]};
 const bins=Array.from({length:5},(_,i)=>({lower:i*.2,upper:(i+1)*.2,count:0,confidence:0,accuracy:0}));
 for(const s of samples){const b=bins[Math.min(4,Math.floor(s.confidence*5))];b.count++;b.confidence+=s.confidence;b.accuracy+=s.correct;}
 let ece=0;
 for(const b of bins)if(b.count){b.confidence/=b.count;b.accuracy/=b.count;ece+=b.count/samples.length*Math.abs(b.confidence-b.accuracy);}
 return {samples:samples.length,expectedConfidence:mean(samples.map(x=>x.confidence)),observedAccuracy:mean(samples.map(x=>x.correct)),ece,bins};
}
function summarise(c,cells,rows,mode){
 const rewards=rows.flatMap(x=>x.rewards),regrets=rows.flatMap(x=>x.regrets),samples=cells.flatMap(x=>x.confidenceSamples);
 return {experiment:"E002.15 competing hypotheses, confidence calibration and selective revalidation",mode,environment:c.environment,seed:c.seed,
 meanReward:mean(rewards),meanRegret:mean(regrets),detections:cells.reduce((s,x)=>s+x.detections,0),
 falseAlarms:cells.reduce((s,x)=>s+x.falseAlarms,0),contextResets:cells.reduce((s,x)=>s+x.contextResets,0),
 staleActionUses:cells.reduce((s,x)=>s+x.staleUses,0),knowledgeReuses:cells.reduce((s,x)=>s+x.reuses,0),
 meanDetectionOffset:mean(cells.flatMap(x=>x.detectionOffsets??[])),calibration:calibration(samples),
 phaseMeanReward:[0,1,2].map(ctx=>mean(rows.filter(x=>x.ctx===ctx).flatMap(x=>x.rewards)))};
}
export function runExperiment(options={}){
 const c=validate(options),mode=c.mode??"selective_revalidation",r=rng(c.seed+1501),noise=rng(c.seed+1511),cells=makeCells(c,r),rows=[];
 for(let epoch=0;epoch<c.epochs;epoch++){
  const ctx=contextAt(epoch,c.phaseLength),visit=visitAt(epoch,c.phaseLength),offset=epoch%c.phaseLength,rewards=[],regrets=[];
  for(const cell of cells){
   if(mode==="always_relearn"&&visit>0&&cell.lastVisit[ctx]!==visit){resetContext(cell,ctx);}
   cell.lastVisit[ctx]=visit;
   const knowledge=cell.knowledge[ctx];
   let action;
   if(mode==="random")action=Math.floor(r()*5);
   else if((mode==="blind_memory"||mode==="selective_revalidation")&&knowledge){action=knowledge.action;cell.reuses++;}
   else action=chooseUcb(cell.stats[ctx],c,r);
   if(mode==="blind_memory"&&knowledge&&visit>knowledge.createdVisit&&expected(cell,ctx,action,visit,c.environment)<knowledge.baselineExpected-.05)cell.staleUses++;
   const result=sample(cell,ctx,action,visit,offset,c,noise);
   const oracle=Math.max(...Array.from({length:5},(_,a)=>expected(cell,ctx,a,visit,c.environment)));
   rewards.push(result.target);regrets.push(oracle-result.target);cell.reward+=result.target;cell.regret+=oracle-result.target;
   if(mode!=="random")update(cell.stats[ctx],action,result.value,c);
   if(mode==="selective_revalidation"&&knowledge&&visit>knowledge.createdVisit){
    const block=cell.residualBlocks[ctx];
    block.push(knowledge.expected-result.value);
    if(block.length>=6){
     const blockMean=mean(block),blockSd=Math.sqrt(variance(block));
     const standardizedShift=(Math.abs(blockMean)*Math.sqrt(block.length))/Math.max(c.noise,blockSd);
     cell.cusum[ctx]=Math.max(0,cell.cusum[ctx]+standardizedShift-c.cusumAllowance);
     cell.residualBlocks[ctx]=[];
     if(cell.cusum[ctx]>=c.detectionThreshold){
      cell.detections++;cell.detectionOffsets??=[];cell.detectionOffsets.push(offset);
      if(c.environment==="stationary"||c.environment==="noisy_stationary"||c.environment==="transient_noise")cell.falseAlarms++;
      resetContext(cell,ctx);
     }
    }
   }
   if(offset===c.phaseLength-1&&visit===0&&mode!=="random")makeKnowledge(cell,ctx,c,visit);
   if(offset===c.phaseLength-1&&visit>0&&mode==="selective_revalidation"&&!cell.knowledge[ctx]&&cell.stats[ctx].counts.reduce((s,x)=>s+x,0)>0)makeKnowledge(cell,ctx,c,visit);
  }
  rows.push({ctx,visit,rewards,regrets});
 }
 return summarise(c,cells,rows,mode);
}
export function runSuite(options={}){return ["random","local_ucb","blind_memory","selective_revalidation","always_relearn"].map(mode=>runExperiment({...options,mode}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>15029+i),environments=["stationary","noisy_stationary","global_shift","isolated_context_shift","transient_noise"],...options}={}){
 const modes=["random","local_ucb","blind_memory","selective_revalidation","always_relearn"],results=[];
 for(const environment of environments){
  const conditions=modes.map(mode=>({mode,runs:seeds.map(seed=>runExperiment({...options,seed,environment,mode}))}));
  const baseline=conditions.find(x=>x.mode==="local_ucb").runs;
  results.push({environment,conditions:conditions.map(({mode,runs})=>{
   const avg=k=>mean(runs.map(x=>x[k])),d=runs.map((x,i)=>x.meanReward-baseline[i].meanReward);
   return {mode,runs:runs.length,meanReward:avg("meanReward"),meanRegret:avg("meanRegret"),
    pairedDeltaVsLocalUcb:mean(d),pairedDeltaStdDev:Math.sqrt(variance(d)),detections:avg("detections"),
    falseAlarms:avg("falseAlarms"),contextResets:avg("contextResets"),staleActionUses:avg("staleActionUses"),
    knowledgeReuses:avg("knowledgeReuses"),meanDetectionOffset:avg("meanDetectionOffset"),
    confidence:mean(runs.map(x=>x.calibration.expectedConfidence)),accuracy:mean(runs.map(x=>x.calibration.observedAccuracy)),ece:mean(runs.map(x=>x.calibration.ece))};
  })});
 }
 return {experiment:"E002.15 competing hypotheses, confidence calibration and selective revalidation",seeds,results};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
 console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>15029+i)})},null,2));
}