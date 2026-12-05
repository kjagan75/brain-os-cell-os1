import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const GENOME_HASH = createHash("sha256").update("CELL-OS-E002.6-shared-genome").digest("hex");
const clamp = (x, lo=0, hi=1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
const normalise = xs => { const s=xs.reduce((a,b)=>a+b,0); return s ? xs.map(x=>x/s) : xs.map(()=>1/xs.length); };
function rng(seed) { let s=seed>>>0; return () => ((s=(1664525*s+1013904223)>>>0)/4294967296); }
function shuffle(xs, random) { const a=[...xs]; for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function demandAt(epoch) {
  const phase=epoch<100?0:epoch<200?1:2;
  const target=[0,1,2][phase],d=Array(5).fill(0.09);d[target]=0.64;return normalise(d);
}
function makeCell(id, sensorRng, policySeed, parent=null, epoch=0) {
  const sensors=parent?[...parent.sensors]:shuffle([0,1,2,3,4],sensorRng).slice(0,2);
  return {id,parentId:parent?.id??null,birthEpoch:epoch,genomeHash:GENOME_HASH,sensors,
    estimates:parent?[...parent.estimates]:Array(5).fill(0.2),lastObservations:Array(5).fill(null),
    active:true,alive:true,failedUntil:null,energy:parent?Math.max(0.45,parent.energy-0.18):0.82,
    rewardAverage:parent?parent.rewardAverage:0.35,age:0,nextBirthEpoch:epoch+25,offspring:0,
    policySeed,actionCounts:Array(5).fill(0)};
}
function entropy(xs) {
  const total=xs.reduce((a,b)=>a+b,0);if(!total)return 0;
  return -xs.reduce((h,x)=>{if(!x)return h;const p=x/total;return h+p*Math.log(p);},0)/Math.log(xs.length);
}
function makeOptions(options) {
  const cfg={initialPopulation:80,maxPopulation:100,epochs:320,seed:6026,neighbours:3,
    failureEpoch:90,failureFraction:0.2,failureDuration:12,joinEpoch:130,joinCount:10,
    leaveEpoch:190,leaveFraction:0.1,reproductionStart:210,reproductionEnd:290,
    reproductionProbability:0.035,energyBirthThreshold:0.68,rewardBirthThreshold:0.25,
    energyBirthCost:0.25,learningRate:0.22,exploration:0.025,observationNoise:0.02,...options};
  if(!Number.isInteger(cfg.initialPopulation)||cfg.initialPopulation<10)throw new Error("initialPopulation must be an integer >= 10");
  if(!Number.isInteger(cfg.maxPopulation)||cfg.maxPopulation<cfg.initialPopulation)throw new Error("maxPopulation must be >= initialPopulation");
  if(!Number.isInteger(cfg.epochs)||cfg.epochs<250)throw new Error("epochs must be an integer >= 250");
  if(!["full","no_reproduction","no_join","fixed"].includes(cfg.mode??"full"))throw new Error("mode must be full, no_reproduction, no_join or fixed");
  if(cfg.failureEpoch<0||cfg.failureEpoch+cfg.failureDuration>=cfg.epochs)throw new Error("failure schedule outside run");
  return cfg;
}
export function runExperiment(options={}) {
  const cfg=makeOptions(options),mode=cfg.mode??"full";
  const dynamicJoin=mode==="full"||mode==="no_reproduction";
  const dynamicLeave=mode!=="fixed";
  const reproduce=mode==="full"||mode==="no_join";
  const sensorRng=rng(cfg.seed+11),eventRng=rng(cfg.seed+23),policyRng=rng(cfg.seed+37),noiseRng=rng(cfg.seed+47);
  const cells=Array.from({length:cfg.initialPopulation},(_,id)=>makeCell(id,sensorRng,policyRng(),null,0));
  let nextId=cells.length;
  const scores=[],populationHistory=[],activeHistory=[],birthHistory=[],demandHistory=[];
  const eventCounts={joined:0,left:0,births:0,failures:0,recoveries:0};
  let preFailureScore=null,postFailureScore=null;
  for(let epoch=0;epoch<cfg.epochs;epoch++){
    const demand=demandAt(epoch);demandHistory.push(demand);
    // Temporary system shock: cells are offline, not deleted, and later recover.
    if(epoch===cfg.failureEpoch){
      const candidates=shuffle(cells.filter(c=>c.alive).map(c=>c.id),eventRng);
      const failed=new Set(candidates.slice(0,Math.floor(candidates.length*cfg.failureFraction)));
      for(const c of cells)if(failed.has(c.id)){c.active=false;c.failedUntil=epoch+cfg.failureDuration;eventCounts.failures++;}
    }
    for(const c of cells)if(c.alive&&!c.active&&c.failedUntil!==null&&epoch>=c.failedUntil){
      c.active=true;c.failedUntil=null;eventCounts.recoveries++;
    }
    // New founders enter with the shared genome but independent local sensor coverage.
    if(dynamicJoin&&epoch===cfg.joinEpoch){
      for(let n=0;n<cfg.joinCount&&cells.filter(c=>c.alive).length<cfg.maxPopulation;n++){
        cells.push(makeCell(nextId++,sensorRng,policyRng(),null,epoch));eventCounts.joined++;
      }
    }
    // A fraction of the living population permanently departs.
    if(dynamicLeave&&epoch===cfg.leaveEpoch){
      const living=shuffle(cells.filter(c=>c.alive),eventRng);
      const count=Math.floor(living.length*cfg.leaveFraction);
      for(const c of living.slice(0,count)){c.alive=false;c.active=false;c.failedUntil=null;eventCounts.left++;}
    }
    const living=cells.filter(c=>c.alive),active=living.filter(c=>c.active);
    const observations=new Map();
    for(const c of active){
      const obs=Array(5).fill(null);
      for(const a of c.sensors)obs[a]=clamp(demand[a]+(noiseRng()-0.5)*cfg.observationNoise);
      observations.set(c.id,obs);
    }
    // Dynamic ring: each cell exchanges observations with its nearest living peers.
    const peerEstimates=new Map();
    for(let i=0;i<active.length;i++){
      const c=active[i],sum=Array(5).fill(0),weight=Array(5).fill(0);
      for(let offset=1;offset<=Math.min(cfg.neighbours,Math.floor((active.length-1)/2));offset++){
        for(const j of [(i-offset+active.length)%active.length,(i+offset)%active.length]){
          const peerObs=observations.get(active[j].id);
          for(let a=0;a<5;a++)if(peerObs[a]!==null){sum[a]+=peerObs[a];weight[a]++;}
        }
      }
      peerEstimates.set(c.id,sum.map((v,a)=>weight[a]?v/weight[a]:null));
    }
    const actions=new Map(),rewards=new Map();
    for(const c of active){
      const own=observations.get(c.id),peers=peerEstimates.get(c.id);
      for(let a=0;a<5;a++){
        if(own[a]!==null)c.estimates[a]=cfg.learningRate*own[a]+(1-cfg.learningRate)*c.estimates[a];
        else if(peers[a]!==null)c.estimates[a]=0.62*peers[a]+0.38*c.estimates[a];
      }
      let action;
      if(policyRng()<cfg.exploration)action=Math.floor(policyRng()*5);
      else{
        const probs=normalise(c.estimates.map(x=>0.015+Math.pow(Math.max(0.001,x),1.6)));
        let draw=policyRng();action=4;
        for(let a=0;a<5;a++){draw-=probs[a];if(draw<=0){action=a;break;}}
      }
      actions.set(c.id,action);c.actionCounts[action]++;
      const reward=own[action]!==null?own[action]:c.estimates[action];
      rewards.set(c.id,reward);
    }
    const allocation=Array(5).fill(0);
    for(const a of actions.values())allocation[a]++;
    const allocationRate=normalise(allocation.map(x=>x+0.00001));
    const score=clamp(1-2.5*mean(allocationRate.map((x,a)=>Math.abs(x-demand[a]))));
    scores.push(score);
    for(const c of active){
      const reward=rewards.get(c.id);
      c.rewardAverage=0.92*c.rewardAverage+0.08*reward;
      c.energy=clamp(c.energy+0.014+reward*0.012-0.018,0,1);
      c.age++;
    }
    // Reproduction is triggered by each cell's own energy and reward history.
    // Offspring inherit learned estimates and sensor coverage; no genome mutation occurs.
    if(reproduce&&epoch>=cfg.reproductionStart&&epoch<=cfg.reproductionEnd){
      for(const parent of active){
        if(cells.filter(c=>c.alive).length>=cfg.maxPopulation)break;
        if(parent.age<30||epoch<parent.nextBirthEpoch||parent.energy<cfg.energyBirthThreshold||
           parent.rewardAverage<cfg.rewardBirthThreshold||policyRng()>=cfg.reproductionProbability)continue;
        parent.energy-=cfg.energyBirthCost;parent.nextBirthEpoch=epoch+25;parent.offspring++;
        const child=makeCell(nextId++,sensorRng,policyRng(),parent,epoch);
        cells.push(child);eventCounts.births++;
      }
    }
    if(epoch===cfg.failureEpoch-1)preFailureScore=mean(scores.slice(Math.max(0,scores.length-20)));
    if(epoch===cfg.failureEpoch+cfg.failureDuration-1)postFailureScore=mean(scores.slice(-cfg.failureDuration));
    populationHistory.push(cells.filter(c=>c.alive).length);
    activeHistory.push(living.length?active.length/living.length:0);
    birthHistory.push(eventCounts.births);
  }
  const living=cells.filter(c=>c.alive),active=living.filter(c=>c.active);
  const roleCounts=Array(5).fill(0);
  for(const c of living){const role=c.actionCounts.indexOf(Math.max(...c.actionCounts));roleCounts[role]++;}
  const childCount=cells.filter(c=>c.parentId!==null).length;
  return {experiment:"E002.6",mode,seed:cfg.seed,initialPopulation:cfg.initialPopulation,
    finalPopulation:living.length,peakPopulation:Math.max(...populationHistory),finalActivePopulation:active.length,
    genomeCount:new Set(cells.map(c=>c.genomeHash)).size,uniqueCellIds:new Set(cells.map(c=>c.id)).size,
    events:eventCounts,preFailureScore,postFailureScore,meanScore:mean(scores),finalScore:mean(scores.slice(-20)),
    populationStability:1-(Math.max(...populationHistory)-Math.min(...populationHistory))/cfg.maxPopulation,
    roleDiversity:entropy(roleCounts),roleCounts,offspringCount:childCount,
    meanEnergy:mean(living.map(c=>c.energy)),meanReward:mean(living.map(c=>c.rewardAverage)),
    populationHistory,activeHistory,birthHistory,scores,demandHistory};
}
export function runSuite(options={}) {
  return ["full","no_reproduction","no_join","fixed"].map(mode=>runExperiment({...options,mode}));
}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>6026+i),...options}={}) {
  const modes=["full","no_reproduction","no_join","fixed"];
  return {experiment:"E002.6 dynamic population benchmark",seeds,conditions:modes.map(mode=>{
    const runs=seeds.map(seed=>runExperiment({...options,seed,mode}));
    const avg=key=>mean(runs.map(r=>r[key]));
    return {mode,runs:runs.length,meanScore:avg("meanScore"),finalScore:avg("finalScore"),
      meanFinalPopulation:avg("finalPopulation"),meanPeakPopulation:avg("peakPopulation"),
      meanBirths:mean(runs.map(r=>r.events.births)),meanJoins:mean(runs.map(r=>r.events.joined)),meanDepartures:mean(runs.map(r=>r.events.left)),
      meanFailures:mean(runs.map(r=>r.events.failures)),meanRecoveries:mean(runs.map(r=>r.events.recoveries)),
      meanRoleDiversity:avg("roleDiversity"),meanEnergy:avg("meanEnergy")};
  })};
}
if(process.argv[1]&&import.meta.url===new URL(\`file://\${process.argv[1]}\`).href){
  let config={};try{config=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
  const summary=runBenchmark({...config,seeds:Array.from({length:25},(_,i)=>6026+i)});
  console.log(JSON.stringify({singleSeed:runSuite(config).map(({populationHistory,activeHistory,birthHistory,scores,demandHistory,...r})=>r),benchmark:summary},null,2));
}
