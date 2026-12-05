import { readFileSync } from "node:fs";
export const ACTIONS=["compute","memory","communication","coordination","maintenance"];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const entropy=a=>{const n=a.reduce((s,x)=>s+x,0);if(!n)return 0;return -a.reduce((s,x)=>x?s+(x/n)*Math.log(x/n):s,0)/Math.log(a.length);};
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function shuffle(a,r){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;}
export function demandAt(epoch,phaseLength=120){return [[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]][Math.floor(epoch/phaseLength)%3];}
function validate(o){const c={population:100,epochs:360,phaseLength:120,seed:12029,neighbours:4,sensorsPerCell:2,learningRate:.14,exploration:.08,observationNoise:.02,packetInterval:6,packetSupportMin:3,acceptanceMargin:.015,validationTrials:2,knowledgeWeight:.22,...o};
if(!Number.isInteger(c.population)||c.population<10)throw Error("population must be an integer >= 10");
if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*3)throw Error("epochs must cover three phases");
if(!Number.isInteger(c.neighbours)||c.neighbours<1||c.neighbours>=c.population/2)throw Error("invalid neighbours");
if(!Number.isInteger(c.sensorsPerCell)||c.sensorsPerCell<1||c.sensorsPerCell>5)throw Error("invalid sensor count");
if(!Number.isInteger(c.packetInterval)||c.packetInterval<1||!Number.isInteger(c.packetSupportMin)||c.packetSupportMin<1||!Number.isInteger(c.validationTrials)||c.validationTrials<1)throw Error("invalid packet settings");
if(!["independent","broadcast","trust_on_arrival","receiver_validation","validation_noisy"].includes(c.mode??"receiver_validation"))throw Error("invalid mode");
return c;}
function makeCells(c,r){return Array.from({length:c.population},(_,id)=>({id,sensors:shuffle([0,1,2,3,4],r).slice(0,c.sensorsPerCell),capability:Array.from({length:5},()=>.65+r()*.35),q:Array(5).fill(.2),counts:Array(5).fill(0),phaseCounts:Array.from({length:3},()=>Array(5).fill(0)),history:Array.from({length:3},()=>Array.from({length:5},()=>[])),knowledge:Array.from({length:3},()=>Array(5).fill(null)),pending:Array.from({length:3},()=>Array(5).fill(null)),accepted:0,rejected:0,validated:0,received:0}));}
function neighbours(i,c){const a=[];for(let d=1;d<=c.neighbours;d++)a.push((i-d+c.population)%c.population,(i+d)%c.population);return a;}
function packetFrom(cell,epoch,c){const phase=Math.floor(epoch/c.phaseLength)%3,out=[];for(let a=0;a<5;a++){const h=cell.history[phase][a];if(h.length>=c.packetSupportMin)out.push({source:cell.id,phase,action:a,value:mean(h.slice(-12)),support:Math.min(h.length,12)});}return out;}
export function runExperiment(options={}){const c=validate(options),mode=c.mode??"receiver_validation",r=rng(c.seed+1201),noise=rng(c.seed+1211),policy=rng(c.seed+1221),cells=makeCells(c,r),links=cells.map((_,i)=>neighbours(i,c));
let messages=0,accepted=0,rejected=0,validated=0,unvalidated=0,packetCount=0;const scores=[],phaseScores=[[],[],[]],phaseErrors=[[],[],[]],transferGain=[];
for(let epoch=0;epoch<c.epochs;epoch++){const phase=Math.floor(epoch/c.phaseLength)%3,demand=demandAt(epoch,c.phaseLength);
const observed=cells.map(cell=>{const v=Array(5).fill(null);for(const a of cell.sensors)v[a]=clamp(demand[a]+(noise()-.5)*c.observationNoise);return v;});
const packets=cells.map(cell=>packetFrom(cell,epoch,c));
if(mode!=="independent"&&mode!=="broadcast"&&epoch%c.packetInterval===0){for(let i=0;i<cells.length;i++){const receiver=cells[i];for(const j of links[i])for(const packet of packets[j]){messages++;packetCount++;if(packet.phase!==phase)continue;receiver.received++;
const existing=receiver.knowledge[phase][packet.action];
if(mode==="trust_on_arrival"){receiver.knowledge[phase][packet.action]={value:packet.value,support:packet.support,source:packet.source};receiver.accepted++;accepted++;unvalidated++;continue;}
if(mode==="validation_noisy"&&policy()<.12){receiver.rejected++;rejected++;continue;}
const local=receiver.pending[phase][packet.action];
if(!local||local.source!==packet.source){receiver.pending[phase][packet.action]={...packet,tests:0,total:0};}
else{local.tests++;local.total+=packet.value;}
}}
}
if(mode==="broadcast"&&epoch%c.packetInterval===0){for(let i=0;i<cells.length;i++)for(const j of links[i]){messages++;packetCount++;}}
const actions=[];
for(let i=0;i<cells.length;i++){const cell=cells[i],u=[];
for(let a=0;a<5;a++){let value=cell.q[a]+.06*cell.capability[a];
const knowledge=cell.knowledge[phase][a];
if(mode==="trust_on_arrival"&&knowledge)value+=c.knowledgeWeight*knowledge.value;
if((mode==="receiver_validation"||mode==="validation_noisy")&&knowledge)value+=c.knowledgeWeight*knowledge.value;
if((mode==="receiver_validation"||mode==="validation_noisy")&&!knowledge&&cell.pending[phase][a]&&cell.pending[phase][a].tests>=c.validationTrials)value+=.03;
u.push(value);}
let action=u.indexOf(Math.max(...u));if(policy()<c.exploration)action=Math.floor(policy()*5);actions.push(action);}
const allocation=Array(5).fill(0);
for(let i=0;i<cells.length;i++){const cell=cells[i],a=actions[i],outcome=clamp(demand[a]*cell.capability[a]+(noise()-.5)*c.observationNoise);
cell.q[a]+=c.learningRate*(outcome-cell.q[a]);cell.history[phase][a].push(outcome);cell.counts[a]++;cell.phaseCounts[phase][a]++;allocation[a]++;
const p=cell.pending[phase][a];if(p&&p.action===a){p.tests++;p.total+=outcome;const avg=p.total/Math.max(1,p.tests);if(p.tests>=c.validationTrials){if(avg>=cell.q[a]-c.acceptanceMargin){cell.knowledge[phase][a]={value:avg,support:p.support,source:p.source};cell.accepted++;accepted++;cell.validated++;validated++;}else{cell.rejected++;rejected++;}cell.pending[phase][a]=null;}}}
const rates=allocation.map(x=>x/c.population),error=.5*rates.reduce((s,x,a)=>s+Math.abs(x-demand[a]),0),score=clamp(1-error);scores.push(score);phaseScores[phase].push(score);phaseErrors[phase].push(error);
}
const totals=Array(5).fill(0),dominant=Array(5).fill(0);for(const cell of cells){for(let a=0;a<5;a++)totals[a]+=cell.counts[a];dominant[cell.counts.indexOf(Math.max(...cell.counts))]++;}
const specialization=mean(cells.map(cell=>entropy(cell.counts.map(x=>x/c.epochs))));
return {experiment:"E002.12",mode,seed:c.seed,meanScore:mean(scores),finalScore:mean(scores.slice(-20)),phaseScores:phaseScores.map(mean),phaseDemandError:phaseErrors.map(mean),actionDistribution:totals,withinCellSpecialization:1-specialization,populationRoleDiversity:entropy(dominant),messages,packets:packetCount,accepted,rejected,validated,unvalidated,acceptanceRate:accepted/Math.max(1,accepted+rejected),meanKnowledgePerCell:mean(cells.map(x=>x.knowledge.flat().filter(Boolean).length))};}
export function runSuite(options={}){return ["independent","broadcast","trust_on_arrival","receiver_validation","validation_noisy"].map(mode=>runExperiment({...options,mode}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>12029+i),...options}={}){const modes=["independent","broadcast","trust_on_arrival","receiver_validation","validation_noisy"],results=modes.map(mode=>({mode,runs:seeds.map(seed=>runExperiment({...options,seed,mode}))})),baseline=results[0].runs;return {experiment:"E002.12 receiver-validated knowledge transfer",seeds,conditions:results.map(({mode,runs})=>{const avg=k=>mean(runs.map(x=>x[k])),d=runs.map((x,i)=>x.meanScore-baseline[i].meanScore),dm=mean(d);return {mode,runs:runs.length,meanScore:avg("meanScore"),finalScore:avg("finalScore"),pairedDeltaVsIndependent:dm,pairedDeltaStdDev:Math.sqrt(mean(d.map(x=>(x-dm)**2))),withinCellSpecialization:avg("withinCellSpecialization"),populationRoleDiversity:avg("populationRoleDiversity"),messages:avg("messages"),packets:avg("packets"),accepted:avg("accepted"),rejected:avg("rejected"),validated:avg("validated"),unvalidated:avg("unvalidated"),acceptanceRate:avg("acceptanceRate"),meanKnowledgePerCell:avg("meanKnowledgePerCell"),phaseScores:[0,1,2].map(p=>mean(runs.map(x=>x.phaseScores[p])))}})};}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>12029+i)})},null,2));}
