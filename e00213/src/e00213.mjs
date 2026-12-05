import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const clamp = (x, lo=0, hi=1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
const variance = xs => xs.length > 1 ? mean(xs.map(x=>(x-mean(xs))**2)) : 0;
function rng(seed) { let s=seed>>>0; return () => ((s=(1664525*s+1013904223)>>>0)/4294967296); }

export function contextAt(epoch, phaseLength=60) {
  return Math.floor(epoch/phaseLength)%3;
}
export function demandAt(context) {
  return [[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]][context];
}
function validate(options) {
  const c={population:100,epochs:360,phaseLength:60,seed:13029,learningRate:.25,exploration:.12,
    noise:.025,minEvidence:3,validationPairs:3,acceptanceMargin:.008,retentionProbability:.82,...options};
  if(!Number.isInteger(c.population)||c.population<10) throw Error("population must be an integer >= 10");
  if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*6) throw Error("epochs must cover six context windows");
  if(!["random","local_ucb","hypothesis_retention","hypothesis_forgetting"].includes(c.mode??"hypothesis_retention")) throw Error("invalid mode");
  if(c.noise<0||c.noise>.5||c.learningRate<=0||c.learningRate>1||c.exploration<0||c.exploration>1) throw Error("invalid learning settings");
  if(!Number.isInteger(c.minEvidence)||c.minEvidence<1||!Number.isInteger(c.validationPairs)||c.validationPairs<2) throw Error("invalid evidence settings");
  return c;
}
function makeCells(c,r) {
  return Array.from({length:c.population},(_,id)=>({
    id, capability:Array.from({length:5},()=>.65+r()*.35),
    counts:Array.from({length:3},()=>Array(5).fill(0)),
    sums:Array.from({length:3},()=>Array(5).fill(0)),
    q:Array.from({length:3},()=>Array(5).fill(.2)),
    knowledge:Array(3).fill(null), hypothesis:Array(3).fill(null),
    generated:0,tested:0,accepted:0,rejected:0,reused:0,forgotten:0,
    reward:0,regret:0,history:[]
  }));
}
function observe(cell,ctx,action,c,noise) {
  const expected=demandAt(ctx)[action]*cell.capability[action];
  return {value:clamp(expected+(noise()-.5)*c.noise),expected};
}
function update(cell,ctx,a,value,c) {
  cell.counts[ctx][a]++; cell.sums[ctx][a]+=value;
  cell.q[ctx][a]+=c.learningRate*(value-cell.q[ctx][a]);
}
function chooseUcb(cell,ctx,epoch,c,r) {
  const counts=cell.counts[ctx],total=counts.reduce((a,b)=>a+b,0)+1;
  for(let a=0;a<5;a++) if(counts[a]===0) return a;
  if(r()<c.exploration) return Math.floor(r()*5);
  let best=0,bestScore=-Infinity;
  for(let a=0;a<5;a++) {
    const score=cell.q[ctx][a]+Math.sqrt(1.7*Math.log(total)/counts[a]);
    if(score>bestScore){bestScore=score;best=a;}
  }
  return best;
}
function beginHypothesis(cell,ctx,c) {
  const counts=cell.counts[ctx];
  if(counts.some(n=>n<c.minEvidence)) return false;
  const order=[0,1,2,3,4].sort((a,b)=>cell.q[ctx][b]-cell.q[ctx][a]);
  const candidate=order[0],incumbent=order[1];
  if(candidate===incumbent) return false;
  cell.hypothesis[ctx]={candidate,incumbent,candidateValues:[],incumbentValues:[],next:"candidate"};
  cell.generated++; return true;
}
function selectAction(cell,ctx,c,r,mode,windowIndex) {
  const h=cell.hypothesis[ctx],k=cell.knowledge[ctx];
  if(mode==="hypothesis_retention"||mode==="hypothesis_forgetting") {
    if(h) { h.next=h.next==="candidate"?"incumbent":"candidate"; return h.next==="incumbent"?h.candidate:h.incumbent; }
    if(k && r()<c.retentionProbability) { cell.reused++; return k.action; }
  }
  return chooseUcb(cell,ctx,windowIndex,c,r);
}
function summarise(mode,c,cells,perEpoch) {
  const allRewards=perEpoch.flatMap(x=>x.rewards),allRegrets=perEpoch.flatMap(x=>x.regrets);
  const phaseReward=[0,1,2].map(ctx=>mean(perEpoch.filter(x=>x.ctx===ctx).flatMap(x=>x.rewards)));
  const phaseRegret=[0,1,2].map(ctx=>mean(perEpoch.filter(x=>x.ctx===ctx).flatMap(x=>x.regrets)));
  const knowledge=cells.flatMap(x=>x.knowledge).filter(Boolean);
  const accepted=cells.reduce((s,x)=>s+x.accepted,0),generated=cells.reduce((s,x)=>s+x.generated,0);
  const tested=cells.reduce((s,x)=>s+x.tested,0),rejected=cells.reduce((s,x)=>s+x.rejected,0);
  const accurate=knowledge.filter(k=>k.action===k.oracleAction).length;
  return {experiment:"E002.13",mode,seed:c.seed,meanReward:mean(allRewards),meanRegret:mean(allRegrets),
    phaseMeanReward:phaseReward,phaseMeanRegret:phaseRegret,
    hypothesisGenerated:generated,hypothesisTested:tested,hypothesisAccepted:accepted,hypothesisRejected:rejected,
    retainedKnowledge:knowledge.length,knowledgeAccuracy:knowledge.length?accurate/knowledge.length:0,
    knowledgeReused:cells.reduce((s,x)=>s+x.reused,0),knowledgeForgotten:cells.reduce((s,x)=>s+x.forgotten,0),
    meanEvidencePerKnowledge:mean(knowledge.map(k=>k.evidence)),cellsWithKnowledge:cells.filter(x=>x.knowledge.some(Boolean)).length};
}
export function runExperiment(options={}) {
  const c=validate(options),mode=c.mode??"hypothesis_retention";
  const r=rng(c.seed+1301),noise=rng(c.seed+1311),cells=makeCells(c,r),perEpoch=[];
  let previousContext=0;
  for(let epoch=0;epoch<c.epochs;epoch++) {
    const ctx=contextAt(epoch,c.phaseLength),windowIndex=Math.floor(epoch/c.phaseLength);
    if(epoch>0&&ctx!==previousContext&&mode==="hypothesis_forgetting") {
      for(const cell of cells) { if(cell.knowledge[previousContext]){cell.knowledge[previousContext]=null;cell.forgotten++;} }
    }
    previousContext=ctx;
    const rewards=[],regrets=[];
    for(const cell of cells) {
      let action;
      if(mode==="random") action=Math.floor(r()*5);
      else if(mode==="local_ucb") action=chooseUcb(cell,ctx,epoch,c,r);
      else action=selectAction(cell,ctx,c,r,mode,windowIndex);
      const result=observe(cell,ctx,action,c,noise);
      update(cell,ctx,action,result.value,c);
      cell.reward+=result.expected;
      const oracle=Math.max(...demandAt(ctx).map((d,a)=>d*cell.capability[a]));
      const regret=oracle-result.expected;
      cell.regret+=regret; rewards.push(result.expected);regrets.push(regret);
      const h=cell.hypothesis[ctx];
      if(h && (mode==="hypothesis_retention"||mode==="hypothesis_forgetting")) {
        if(action===h.candidate) h.candidateValues.push(result.value);
        if(action===h.incumbent) h.incumbentValues.push(result.value);
        if(h.candidateValues.length>=c.validationPairs&&h.incumbentValues.length>=c.validationPairs) {
          cell.tested++;
          const candidateMean=mean(h.candidateValues),incumbentMean=mean(h.incumbentValues);
          if(candidateMean>=incumbentMean+c.acceptanceMargin) {
            const oracleAction=cell.capability.map((v,a)=>demandAt(ctx)[a]*v).indexOf(oracle);
            cell.knowledge[ctx]={action:h.candidate,oracleAction,evidence:h.candidateValues.length+h.incumbentValues.length,
              advantage:candidateMean-incumbentMean,confidence:1-Math.exp(-h.candidateValues.length-h.incumbentValues.length)};
            cell.accepted++;
          } else cell.rejected++;
          cell.hypothesis[ctx]=null;
        }
      }
      if(!cell.hypothesis[ctx]&&mode!=="random"&&mode!=="local_ucb"&&!cell.knowledge[ctx]) beginHypothesis(cell,ctx,c);
    }
    perEpoch.push({ctx,rewards,regrets});
  }
  return summarise(mode,c,cells,perEpoch);
}
export function runSuite(options={}) {
  return ["random","local_ucb","hypothesis_retention","hypothesis_forgetting"].map(mode=>runExperiment({...options,mode}));
}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>13029+i),...options}={}) {
  const modes=["random","local_ucb","hypothesis_retention","hypothesis_forgetting"];
  const results=modes.map(mode=>({mode,runs:seeds.map(seed=>runExperiment({...options,seed,mode}))}));
  const baseline=results.find(x=>x.mode==="local_ucb").runs;
  return {experiment:"E002.13 independent knowledge acquisition and hypothesis testing",seeds,
    conditions:results.map(({mode,runs})=>{
      const avg=k=>mean(runs.map(x=>x[k]));
      const delta=runs.map((x,i)=>x.meanReward-baseline[i].meanReward),dm=mean(delta);
      return {mode,runs:runs.length,meanReward:avg("meanReward"),meanRegret:avg("meanRegret"),
        pairedDeltaVsLocalUcb:dm,pairedDeltaStdDev:Math.sqrt(variance(delta)),
        hypothesisGenerated:avg("hypothesisGenerated"),hypothesisTested:avg("hypothesisTested"),
        hypothesisAccepted:avg("hypothesisAccepted"),hypothesisRejected:avg("hypothesisRejected"),
        retainedKnowledge:avg("retainedKnowledge"),knowledgeAccuracy:avg("knowledgeAccuracy"),
        knowledgeReused:avg("knowledgeReused"),knowledgeForgotten:avg("knowledgeForgotten"),
        phaseMeanReward:[0,1,2].map(p=>mean(runs.map(x=>x.phaseMeanReward[p]))),
        phaseMeanRegret:[0,1,2].map(p=>mean(runs.map(x=>x.phaseMeanRegret[p])))};
    })};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href) {
  let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
  console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>13029+i)})},null,2));
}
