import {readFileSync} from "node:fs";import {createHash} from "node:crypto";
export const CAPABILITIES=["compute","memory","communication","coordination","maintenance"];
const D={population:100,epochs:240,seed:20261205,neighbours:6,learningRate:.12,hebbianRate:.025,exploration:.12,learning:true,communication:true,evolution:false,energyCost:.006,energyRecovery:.012};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),argmax=a=>a.reduce((m,x,i)=>x>a[m]?i:m,0),mean=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length);
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function demandAt(t){return t<80?[.55,.15,.1,.1,.1]:t<160?[.1,.55,.1,.15,.1]:[.1,.1,.5,.2,.1];}
function makeNetwork(n,k,r){return Array.from({length:n},(_,i)=>{const a=Array.from({length:n},(_,j)=>j).filter(j=>j!==i);for(let x=a.length-1;x>0;x--){const y=Math.floor(r()*(x+1));[a[x],a[y]]=[a[y],a[x]];}return a.slice(0,Math.min(k,n-1)).map(target=>({target,weight:.2}));});}
export function runExperiment(options={}){
 const c={...D,...options};if(!Number.isInteger(c.population)||c.population<2||!Number.isInteger(c.epochs)||c.epochs<1)throw Error("population >= 2 and epochs >= 1 required");if(c.evolution)throw Error("Genetic evolution is disabled in E002");
 const random=rng(c.seed),genomeHash=createHash("sha256").update("E002-identical-cell-genome-v1").digest("hex");
 const cells=Array.from({length:c.population},(_,id)=>({id,genomeHash,energy:1,q:Array(5).fill(0),counts:Array(5).fill(0),lastAction:0,rewardTotal:0}));
 const net=makeNetwork(c.population,c.neighbours,random),initial=net.flat().map(e=>e.weight),scores=[];
 for(let t=0;t<c.epochs;t++){
  const demand=demandAt(t),context=argmax(demand),votes=cells.map(()=>Array(5).fill(0));
  if(c.communication)for(const cell of cells)for(const edge of net[cell.id])votes[edge.target][cell.lastAction]+=edge.weight;
  const actions=cells.map(cell=>{if(random()<c.exploration)return Math.floor(random()*5);return argmax(cell.q.map((q,a)=>q+(c.communication?.16*votes[cell.id][a]:0)));});
  const counts=Array(5).fill(0);for(const a of actions)counts[a]++;const allocation=counts.map(x=>x/c.population);
  const score=1-allocation.reduce((s,x,i)=>s+Math.abs(x-demand[i]),0)/2;scores.push(score);
  for(const cell of cells){const a=actions[cell.id],fit=1-Math.abs((a===context?1:0)-demand[a]),reward=.65*score+.35*fit;cell.rewardTotal+=reward;cell.counts[a]++;if(c.learning)cell.q[a]+=(c.learningRate*(reward-cell.q[a]));cell.energy=clamp(cell.energy-c.energyCost+c.energyRecovery*reward,0,1.2);cell.lastAction=a;}
  // Plasticity stays enabled in the no-signal ablation, separating learning from message consumption.
  if(c.learning)for(let i=0;i<cells.length;i++)for(const edge of net[i])edge.weight=clamp(edge.weight+c.hebbianRate*(actions[i]===actions[edge.target]?1:-.25),.01,1);
 }
 const total=cells.reduce((s,x)=>s+x.counts.reduce((a,b)=>a+b,0),0),distribution=Array.from({length:5},(_,a)=>cells.reduce((s,x)=>s+x.counts[a],0)/Math.max(1,total)),weights=net.flat().map(e=>e.weight),third=Math.max(1,Math.floor(scores.length/3));
 return {experiment:"E002",seed:c.seed,population:c.population,epochs:c.epochs,genomeCount:new Set(cells.map(x=>x.genomeHash)).size,genomeHash,learning:c.learning,communication:c.communication,evolution:false,meanAllocationScore:mean(scores),earlyAllocationScore:mean(scores.slice(0,third)),lateAllocationScore:mean(scores.slice(-third)),meanReward:mean(cells.map(x=>x.rewardTotal/c.epochs)),meanEnergy:mean(cells.map(x=>x.energy)),survivalRate:cells.filter(x=>x.energy>.05).length/c.population,actionDistribution:distribution,distinctCellProfiles:new Set(cells.map(x=>argmax(x.counts))).size,meanHebbianWeightChange:mean(weights.map((w,i)=>Math.abs(w-initial[i])))};
}
export function runSuite(options={}){return [runExperiment({...options,learning:true,communication:true}),runExperiment({...options,learning:false,communication:false}),runExperiment({...options,learning:true,communication:false})];}
if(process.argv[1]&&import.meta.url===new URL(`file://${process.argv[1]}`).href){let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}console.log(JSON.stringify(runSuite(cfg),null,2));}