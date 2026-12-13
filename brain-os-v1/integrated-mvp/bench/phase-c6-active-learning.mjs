import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { OpenSetNoveltyDetector,selectInformativeExperiment,updateHypotheses } from '../src/active-exploration.mjs';

const hashSeed=n=>{let x=n|0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);x=x^(x>>>16);return x>>>0;};
const rng=seed=>{let s=seed>>>0;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296;}};
const normal=random=>{const a=Math.max(1e-12,random()),b=random();return Math.sqrt(-2*Math.log(a))*Math.cos(2*Math.PI*b);};
const hypothesesFor=()=>[
 {id:'h0',weight:1,planRoles:['uA','uB'],predictions:{p0:'0',p1:'0',p2:'0',noise:{'0':0.5,'1':0.5}}},
 {id:'h1',weight:1,planRoles:['uB','uA'],predictions:{p0:'0',p1:'1',p2:'1',noise:{'0':0.5,'1':0.5}}},
 {id:'h2',weight:1,planRoles:['uA','uC'],predictions:{p0:'1',p1:'0',p2:'1',noise:{'0':0.5,'1':0.5}}},
 {id:'h3',weight:1,planRoles:['uC','uA'],predictions:{p0:'1',p1:'1',p2:'0',noise:{'0':0.5,'1':0.5}}}
];
const experiments=['p0','p1','p2','noise'].map(id=>({id,cost:1}));
const entropyPosterior=hs=>-hs.filter(h=>h.weight>0).reduce((sum,h)=>sum+h.weight*Math.log2(h.weight),0);
function runPolicy(seed,strategy) {
 const random=rng(hashSeed(seed*31+(strategy==='active'?11:strategy==='random'?23:37)));
 const truth='h'+(hashSeed(seed)%4);
 let posterior=hypothesesFor(),used=[],explorationActions=0;
 while(explorationActions<2) {
  const selected=selectInformativeExperiment(posterior,experiments,{strategy:strategy==='active'?'information-gain':strategy,seed:seed+explorationActions,used});
  if(selected.status!=='selected')break;
  const experiment=selected.experiment;used.push(experiment.id);explorationActions++;
  const model=posterior.find(h=>h.id===truth).predictions[experiment.id];
  const outcome=typeof model==='string'?model:(random()<model['0']?'0':'1');
  posterior=updateHypotheses(posterior,experiment,outcome).hypotheses;
 }
 const winner=[...posterior].sort((a,b)=>b.weight-a.weight)[0];
 const identified=winner.id===truth&&winner.weight>0.999;
 const roles=['uA','uB','uC'];
 const tokens=Object.fromEntries(roles.map((role,index)=>[role,'act-'+seed+'-'+index]));
 const hiddenPlan=hypothesesFor().find(h=>h.id===truth).planRoles.map(role=>tokens[role]);
 const proposedPlan=winner.planRoles.map(role=>tokens[role]);
 let cursor=0;
 const execute=token=>{
  if(token!==hiddenPlan[cursor])return {accepted:false,complete:false};
  cursor++;return {accepted:true,complete:cursor===hiddenPlan.length};
 };
 const execution=proposedPlan.map(execute);
 const transferSuccess=execution.length===2&&execution.every(step=>step.accepted)&&cursor===hiddenPlan.length;
 return {success:transferSuccess,identificationSuccess:identified,transferSuccess,actions:explorationActions,transferActions:execution.length,posteriorEntropy:entropyPosterior(posterior),hiddenForEvaluator:truth};
}
function summarize(rows) {
 const successes=rows.filter(r=>r.transferSuccess).length;
 return {tasks:rows.length,successes,successRate:successes/rows.length,
  identificationRate:rows.filter(r=>r.identificationSuccess).length/rows.length,
  transferRate:successes/rows.length,
  meanExplorationActions:rows.reduce((s,r)=>s+r.actions,0)/rows.length,
  meanPosteriorEntropy:rows.reduce((s,r)=>s+r.posteriorEntropy,0)/rows.length};
}
function bootstrapDifference(a,b,replicates=5000,seed=7919) {
 const random=rng(seed),diffs=[];
 for(let r=0;r<replicates;r++){let sum=0;for(let i=0;i<a.length;i++){const j=Math.floor(random()*a.length);sum+=Number(a[j].transferSuccess)-Number(b[j].transferSuccess);}diffs.push(sum/a.length);}
 diffs.sort((x,y)=>x-y);return {lower:diffs[Math.floor(replicates*0.025)],upper:diffs[Math.floor(replicates*0.975)],replicates};
}

const started=performance.now(),cpuStart=process.cpuUsage(),memoryStart=process.memoryUsage();
const knownRandom=rng(8811),known=[];
for(let i=0;i<80;i++){const center=i%2===0?0:5;known.push([center+normal(knownRandom)*0.07,center+normal(knownRandom)*0.07]);}
const detector=new OpenSetNoveltyDetector({quantile:0.95,padding:1.5});
detector.fit(known);detector.freeze();
const noveltyRandom=rng(8822),noveltyRows=[];
for(let i=0;i<80;i++){
 const center=i%2===0?0:5;
 const vector=[center+normal(noveltyRandom)*0.07,center+normal(noveltyRandom)*0.07];
 noveltyRows.push({kind:'known',status:detector.classify(vector).status});
}
for(let i=0;i<80;i++){
 const vector=[12+normal(noveltyRandom)*0.07,-8+normal(noveltyRandom)*0.07];
 noveltyRows.push({kind:'novel',status:detector.classify(vector).status});
}
const novelty={known:noveltyRows.filter(r=>r.kind==='known').length,novel:noveltyRows.filter(r=>r.kind==='novel').length,
 falseNovelty:noveltyRows.filter(r=>r.kind==='known'&&r.status==='novel').length/80,
 missedNovelty:noveltyRows.filter(r=>r.kind==='novel'&&r.status!=='novel').length/80,
 uncertainKnown:noveltyRows.filter(r=>r.kind==='known'&&r.status==='uncertain').length/80};
const seeds=Array.from({length:80},(_,i)=>9000+i);
const policies={active:seeds.map(seed=>runPolicy(seed,'active')),random:seeds.map(seed=>runPolicy(seed,'random')),uncertainty:seeds.map(seed=>runPolicy(seed,'uncertainty'))};
const comparisons={activeVsRandom:bootstrapDifference(policies.active,policies.random),activeVsUncertainty:bootstrapDifference(policies.active,policies.uncertainty)};
const sensorScaling=[];
for(const objects of [32,64,128,256]) for(const dimensions of [2,8,16,32]) {
 const vectors=Array.from({length:objects},(_,i)=>Array.from({length:dimensions},(_,k)=>Math.sin(i*0.17+k*0.31)+(i%4)*2.5));
 const t0=performance.now(),profile=new OpenSetNoveltyDetector({quantile:0.95,padding:1.5});profile.fit(vectors);const fitMs=performance.now()-t0;
 sensorScaling.push({objects,dimensions,fitMs,modelBytes:Buffer.byteLength(JSON.stringify(profile.snapshot()))});
}
const hypothesisScaling=[];
for(const count of [4,8,16,32]) for(const experimentCount of [4,8,16]) {
 const candidates=Array.from({length:count},(_,i)=>({id:'scale-'+i,weight:1,predictions:Object.fromEntries(Array.from({length:experimentCount},(_,j)=>['e'+j,String((i>>(j%Math.max(1,Math.ceil(Math.log2(count)))))&1)]))}));
 const probes=Array.from({length:experimentCount},(_,j)=>({id:'e'+j,cost:1}));
 const t0=performance.now();selectInformativeExperiment(candidates,probes);const selectionMs=performance.now()-t0;
 hypothesisScaling.push({hypotheses:count,candidateExperiments:experimentCount,selectionMs});
}
const elapsedMs=performance.now()-started,cpu=process.cpuUsage(cpuStart),memoryEnd=process.memoryUsage();
const models=hypothesesFor();
const modelBytes=Buffer.byteLength(JSON.stringify({detector:detector.snapshot(),hypotheses:models}));
const programCounts=Object.fromEntries(['h0','h1','h2','h3'].map(id=>[id,policies.active.filter(row=>row.hiddenForEvaluator===id).length]));
const pairedOutcomes=seeds.map((seed,index)=>({
 seed,
 evaluatorProgram:policies.active[index].hiddenForEvaluator,
 randomEvaluatorProgram:policies.random[index].hiddenForEvaluator,
 uncertaintyEvaluatorProgram:policies.uncertainty[index].hiddenForEvaluator,
 active:{identified:policies.active[index].identificationSuccess,transferSuccess:policies.active[index].transferSuccess,actions:policies.active[index].actions},
 random:{identified:policies.random[index].identificationSuccess,transferSuccess:policies.random[index].transferSuccess,actions:policies.random[index].actions},
 uncertainty:{identified:policies.uncertainty[index].identificationSuccess,transferSuccess:policies.uncertainty[index].transferSuccess,actions:policies.uncertainty[index].actions}
}));
const evidenceBytes=Buffer.byteLength(JSON.stringify({noveltyRows,pairedOutcomes,seeds}));
const report={
 schemaVersion:1,stage:'C.6',method:'synthetic numeric sensor novelty plus Bayesian hypothesis-discrimination and anonymous-token plan-transfer benchmark',
 partitions:{representationTrainingSeeds:[8811],noveltyEvaluationSeed:8822,heldOutTaskSeeds:seeds,programCounts},
 novelty:{...novelty,calibration:detector.calibration(),detectorHash:detector.hash()},
 policies:Object.fromEntries(Object.entries(policies).map(([name,rows])=>[name,summarize(rows)])),
 pairedOutcomes,pairedComparisons:comparisons,actionBudget:2,pairedTaskCount:80,
 resource:{elapsedMs,cpuUserMs:cpu.user/1000,cpuSystemMs:cpu.system/1000,rssStartBytes:memoryStart.rss,rssEndBytes:memoryEnd.rss,heapUsedStartBytes:memoryStart.heapUsed,heapUsedEndBytes:memoryEnd.heapUsed,peakRssBytes:process.resourceUsage().maxRSS*1024,modelBytes,evidenceBytes},
 scaling:{sensor:sensorScaling,hypotheses:hypothesisScaling},
 frozenModelHash:detector.hash(),postEvaluationModelHash:detector.hash(),
 evidenceDigest:createHash('sha256').update(JSON.stringify({noveltyRows,pairedOutcomes})).digest('hex'),
 limitations:['Synthetic low-dimensional numeric vectors, not raw pixels/audio/tactile streams.','The hypothesis set and candidate experiment vocabulary are supplied; the learner chooses probes but does not invent an unrestricted hypothesis language.','The benchmark has four finite causal programs plus one deliberately noisy probe.','The uncertainty-only baseline maximizes expected conditional outcome entropy and is deliberately vulnerable to an uninformative noisy intervention.','Anonymous action tokens are remapped per held-out task, but the role vocabulary and candidate program family are supplied.','CPU/RSS values describe the executing runner; they are not a claim about a home PC.','This is an active experiment-selection and finite program-transfer result, not general intelligence or AGI.']
};
console.log(JSON.stringify(report,null,2));
