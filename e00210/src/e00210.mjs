import { readFileSync } from "node:fs";

export const RESOURCES = ["compute", "memory", "communication", "coordination", "maintenance"];
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
const normalise = xs => { const s=xs.reduce((a,b)=>a+b,0); return s ? xs.map(x=>x/s) : xs.map(()=>1/xs.length); };
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function shuffle(xs,r){const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function entropy(xs){const t=xs.reduce((a,b)=>a+b,0);if(!t)return 0;return -xs.reduce((h,x)=>{if(!x)return h;const p=x/t;return h+p*Math.log(p);},0)/Math.log(xs.length);}
export function demandAt(epoch,phaseLength=120){return [[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]][Math.floor(epoch/phaseLength)%3];}
export function shouldSwitch({currentUtility,candidateUtility,persistenceCount,requiredPersistence,minHoldElapsed,hysteresisMargin}){
  return persistenceCount>=requiredPersistence && minHoldElapsed && candidateUtility>currentUtility+hysteresisMargin;
}
function validate(o){
 const c={population:100,epochs:360,phaseLength:120,seed:10029,neighbours:4,sensorsPerCell:2,learningRate:.16,exploration:.02,observationNoise:.02,
   deficitRate:.08,deficitWeight:.20,capabilityWeight:.10,temperature:7,commitmentTtl:6,confidenceDecay:.9,
   persistenceRequired:4,minHoldEpochs:6,hysteresisMargin:.035,ackThreshold:.12,ackWeight:.025,maxAdjustment:.04,...o};
 if(!Number.isInteger(c.population)||c.population<10)throw Error("population must be an integer >= 10");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*3)throw Error("epochs must cover three phases");
 if(!Number.isInteger(c.neighbours)||c.neighbours<1||c.neighbours>=c.population/2)throw Error("invalid neighbours");
 if(!Number.isInteger(c.persistenceRequired)||c.persistenceRequired<1||!Number.isInteger(c.minHoldEpochs)||c.minHoldEpochs<0)throw Error("invalid persistence or hold duration");
 if(!["independent","instant","hysteresis","hysteresis_no_ack"].includes(c.mode??"hysteresis"))throw Error("invalid mode");
 return c;
}
function neighboursOf(i,c){const ids=[];for(let d=1;d<=c.neighbours;d++){ids.push((i-d+c.population)%c.population,(i+d)%c.population);}return ids;}
function makeCells(c,r){return Array.from({length:c.population},(_,id)=>{
 const sensors=shuffle([0,1,2,3,4],r).slice(0,c.sensorsPerCell);
 const capability=Array.from({length:5},(_,a)=>sensors.includes(a)?.75+r()*.25:.35+r()*.25);
 return {id,sensors,capability,estimate:Array(5).fill(.2),q:Array(5).fill(.2),deficit:Array(5).fill(0),
  action:Math.floor(r()*5),actionSince:0,commitment:null,commitmentUntil:-1,pendingAction:null,pendingCount:0,
  counts:Array(5).fill(0),phaseCounts:Array.from({length:3},()=>Array(5).fill(0)),switches:0,ackCount:0};
});}
export function runExperiment(options={}){
 const c=validate(options),mode=c.mode??"hysteresis",network=mode!=="independent",advanced=mode==="hysteresis"||mode==="hysteresis_no_ack";
 const r=rng(c.seed+1001),noise=rng(c.seed+1013),policy=rng(c.seed+1021),cells=makeCells(c,r),neighbours=cells.map((_,i)=>neighboursOf(i,c));
 const scoreHistory=[],phaseScores=[[],[],[]],phaseErrors=[[],[],[]];
 let messages=0,acks=0,expired=0,totalSwitches=0,adjustmentMagnitude=0;
 for(let epoch=0;epoch<c.epochs;epoch++){
  const phase=Math.floor(epoch/c.phaseLength)%3,demand=demandAt(epoch,c.phaseLength);
  const sensed=cells.map(cell=>{const x=Array(5).fill(null);for(const a of cell.sensors)x[a]=clamp(demand[a]+(noise()-.5)*c.observationNoise);return x;});
  const ads=cells.map(cell=>({action:cell.commitment!==null&&epoch<=cell.commitmentUntil?cell.commitment:null,
    confidence:cell.commitment===null?0:Math.pow(c.confidenceDecay,Math.max(0,epoch-cell.actionSince)),
    capacity:cell.commitment===null?0:cell.capability[cell.commitment],sensed:sensed[cell.id]}));
  const peerInfo=cells.map((cell,i)=>{
   const supply=Array(5).fill(0),signals=Array.from({length:5},()=>[]),count=Array(5).fill(0);
   if(network)for(const j of neighbours[i]){
    messages++;const ad=ads[j];
    if(ad.action!==null&&ad.confidence>.05){supply[ad.action]+=ad.capacity*ad.confidence;count[ad.action]++;}
    else if(cells[j].commitment!==null&&epoch>cells[j].commitmentUntil)expired++;
    for(let a=0;a<5;a++)if(ad.sensed[a]!==null)signals[a].push(ad.sensed[a]);
   }
   return {supply,signals,count};
  });
  const proposals=[],switchMeta=[];
  for(let i=0;i<cells.length;i++){
   const cell=cells[i],peer=peerInfo[i];
   for(let a=0;a<5;a++){
    if(sensed[i][a]!==null)cell.estimate[a]=.75*sensed[i][a]+.25*cell.estimate[a];
    else if(peer.signals[a].length)cell.estimate[a]=.7*mean(peer.signals[a])+.3*cell.estimate[a];
    const supplyRate=peer.supply[a]/Math.max(1,neighbours[i].length);
    const raw=clamp(cell.estimate[a]-supplyRate,-.5,.5);
    cell.deficit[a]=clamp(cell.deficit[a]+c.deficitRate*(raw-cell.deficit[a]),-.5,.5);
   }
   const utilities=cell.estimate.map((v,a)=>Math.max(.001,v+(advanced?c.deficitWeight*cell.deficit[a]:mode==="instant"?.22*(cell.estimate[a]-peer.supply[a]/neighbours[i].length):0)+c.capabilityWeight*cell.capability[a]+.10*cell.q[a]));
   let candidate=utilities.indexOf(Math.max(...utilities));
   if(policy()<c.exploration)candidate=Math.floor(policy()*5);
   const current=cell.action;
   let selected=current,ack=false,switched=false;
   if(candidate!==current){
    if(advanced){
     if(cell.pendingAction===candidate)cell.pendingCount++;else{cell.pendingAction=candidate;cell.pendingCount=1;}
     const hold=epoch-cell.actionSince>=c.minHoldEpochs;
     const persistent=cell.pendingCount>=c.persistenceRequired;
     let votes=0;
     if(mode==="hysteresis")for(const j of neighbours[i]){
      const p=cells[j];const shortage=p.estimate[candidate]-(peerInfo[j].supply[candidate]/Math.max(1,neighbours[j].length));
      if(shortage>c.ackThreshold&&p.capability[candidate]>=.55)votes++;
     }
     ack=mode==="hysteresis_no_ack"||votes>0;
     if(shouldSwitch({currentUtility:utilities[current],candidateUtility:utilities[candidate],persistenceCount:cell.pendingCount,requiredPersistence:c.persistenceRequired,minHoldElapsed:hold&&ack,hysteresisMargin:c.hysteresisMargin})){
      selected=candidate;switched=true;
     }
    }else{selected=candidate;switched=true;}
   }else{cell.pendingAction=null;cell.pendingCount=0;}
   if(switched){cell.switches++;totalSwitches++;adjustmentMagnitude+=Math.abs(utilities[selected]-utilities[current]);}
   if(mode==="hysteresis"&&switched)acks++;
   switchMeta.push({selected,switched});
   proposals.push(selected);
  }
  const allocation=Array(5).fill(0);
  for(let i=0;i<cells.length;i++){
   const cell=cells[i],action=proposals[i],obs=sensed[i][action],reward=obs===null?cell.estimate[action]:obs;
   cell.q[action]+=c.learningRate*(reward-cell.q[action]);
   if(action!==cell.action){cell.action=action;cell.actionSince=epoch;}
   cell.commitment=action;cell.commitmentUntil=epoch+c.commitmentTtl;
   cell.counts[action]++;cell.phaseCounts[phase][action]++;allocation[action]++;
  }
  const rates=normalise(allocation),error=.5*rates.reduce((s,x,a)=>s+Math.abs(x-demand[a]),0),score=clamp(1-error);
  scoreHistory.push(score);phaseScores[phase].push(score);phaseErrors[phase].push(error);
 }
 const actionTotals=Array(5).fill(0);for(const cell of cells)for(let a=0;a<5;a++)actionTotals[a]+=cell.counts[a];
 const cellEntropy=cells.map(cell=>entropy(cell.counts.map(x=>x/c.epochs)));
 const dominant=Array(5).fill(0);for(const cell of cells)dominant[cell.counts.indexOf(Math.max(...cell.counts))]++;
 const phaseRoles=[0,1,2].map(p=>{const out=Array(5).fill(0);for(const cell of cells){const row=cell.phaseCounts[p];out[row.indexOf(Math.max(...row))]++;}return out;});
 const phaseRoleChange=mean(cells.map(cell=>{const roles=cell.phaseCounts.map(row=>row.indexOf(Math.max(...row)));return(Number(roles[0]!==roles[1])+Number(roles[1]!==roles[2]))/2;}));
 return {experiment:"E002.10",mode,seed:c.seed,meanScore:mean(scoreHistory),finalScore:mean(scoreHistory.slice(-20)),
  phaseScores:phaseScores.map(mean),phaseDemandError:phaseErrors.map(mean),phaseRoles,actionDistribution:actionTotals,
  withinCellSpecialization:1-mean(cellEntropy),populationRoleDiversity:entropy(dominant),
  specializationQuality:(1-mean(cellEntropy))*entropy(dominant),phaseRoleChangeRate:phaseRoleChange,
  messages,expiredCommitments:expired,acknowledgedSwitches:acks,totalSwitches,meanSwitchUtilityDelta:adjustmentMagnitude/Math.max(1,totalSwitches)};
}
export function runSuite(options={}){return ["independent","instant","hysteresis","hysteresis_no_ack"].map(mode=>runExperiment({...options,mode}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>10029+i),...options}={}){
 const modes=["independent","instant","hysteresis","hysteresis_no_ack"];
 const results=modes.map(mode=>({mode,runs:seeds.map(seed=>runExperiment({...options,seed,mode}))}));
 const baseline=results[0].runs;
 return {experiment:"E002.10 persistence and hysteresis benchmark",seeds,conditions:results.map(({mode,runs})=>{
  const avg=k=>mean(runs.map(x=>x[k]));
  const deltas=runs.map((x,i)=>x.meanScore-baseline[i].meanScore);
  return {mode,runs:runs.length,meanScore:avg("meanScore"),finalScore:avg("finalScore"),
   withinCellSpecialization:avg("withinCellSpecialization"),populationRoleDiversity:avg("populationRoleDiversity"),
   specializationQuality:avg("specializationQuality"),phaseRoleChangeRate:avg("phaseRoleChangeRate"),
   messages:avg("messages"),expiredCommitments:avg("expiredCommitments"),acknowledgedSwitches:avg("acknowledgedSwitches"),
   totalSwitches:avg("totalSwitches"),pairedDeltaVsIndependent:avg("meanScore")-avgBaseline(baseline),
   pairedDeltaStdDev:Math.sqrt(mean(deltas.map(x=>(x-mean(deltas))**2))),
   phaseScores:[0,1,2].map(p=>mean(runs.map(x=>x.phaseScores[p])))};
 })};
}
function avgBaseline(xs){return mean(xs.map(x=>x.meanScore));}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
 let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
 console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>10029+i)})},null,2));
}
