import { readFileSync } from "node:fs";
export const RESOURCES=["compute","memory","communication","coordination","maintenance"];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
const variance=xs=>xs.length?mean(xs.map(x=>(x-mean(xs))**2)):1;
const norm=xs=>{const s=xs.reduce((a,b)=>a+b,0);return s?xs.map(x=>x/s):xs.map(()=>1/xs.length);};
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function shuffle(xs,r){const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function entropy(xs){const t=xs.reduce((a,b)=>a+b,0);if(!t)return 0;return -xs.reduce((h,x)=>{if(!x)return h;const p=x/t;return h+p*Math.log(p);},0)/Math.log(xs.length);}
export function demandAt(epoch,phaseLength=120){return [[.36,.25,.17,.13,.09],[.10,.36,.25,.17,.12],[.12,.10,.36,.25,.17]][Math.floor(epoch/phaseLength)%3];}
function validate(o){
 const c={population:100,epochs:360,phaseLength:120,seed:11029,neighbours:4,sensorsPerCell:2,learningRate:.16,exploration:.02,observationNoise:.02,peerWeight:.08,maxPeerAdjustment:.035,confidenceFloor:.15,persistenceRequired:3,localWeight:.8,capabilityWeight:.10,...o};
 if(!Number.isInteger(c.population)||c.population<10)throw Error("population must be an integer >= 10");
 if(!Number.isInteger(c.epochs)||!Number.isInteger(c.phaseLength)||c.phaseLength<10||c.epochs<c.phaseLength*3)throw Error("epochs must cover three phases");
 if(!Number.isInteger(c.neighbours)||c.neighbours<1||c.neighbours>=c.population/2)throw Error("invalid neighbours");
 if(!Number.isInteger(c.sensorsPerCell)||c.sensorsPerCell<1||c.sensorsPerCell>5)throw Error("invalid sensor count");
 if(!Number.isInteger(c.persistenceRequired)||c.persistenceRequired<1)throw Error("invalid persistence");
 if(!["independent","raw_peer","bounded_peer","confidence_peer","persistent_peer"].includes(c.mode??"bounded_peer"))throw Error("invalid mode");
 for(const k of ["peerWeight","maxPeerAdjustment","confidenceFloor"])if(c[k]<0||c[k]>1)throw Error("invalid "+k);
 return c;
}
function makeCells(c,r){return Array.from({length:c.population},(_,id)=>{
 const sensors=shuffle([0,1,2,3,4],r).slice(0,c.sensorsPerCell);
 const capability=Array.from({length:5},(_,a)=>sensors.includes(a)?.75+r()*.25:.35+r()*.25);
 return {id,sensors,capability,estimate:Array(5).fill(.2),q:Array(5).fill(.2),action:Math.floor(r()*5),pendingSign:Array(5).fill(0),pendingCount:Array(5).fill(0),counts:Array(5).fill(0),phaseCounts:Array.from({length:3},()=>Array(5).fill(0)),correctionTotal:0,peerUses:0};
});}
function neighbourIds(i,c){const out=[];for(let d=1;d<=c.neighbours;d++)out.push((i-d+c.population)%c.population,(i+d)%c.population);return out;}
export function runExperiment(options={}){
 const c=validate(options),mode=c.mode??"bounded_peer",network=mode!=="independent",r=rng(c.seed+1101),noise=rng(c.seed+1111),policy=rng(c.seed+1121);
 const cells=makeCells(c,r),neighbours=cells.map((_,i)=>neighbourIds(i,c));
 const scores=[],phaseScores=[[],[],[]],phaseErrors=[[],[],[]];let messages=0,peerUses=0,correctionTotal=0;
 for(let epoch=0;epoch<c.epochs;epoch++){
  const phase=Math.floor(epoch/c.phaseLength)%3,demand=demandAt(epoch,c.phaseLength);
  const sensed=cells.map(cell=>{const v=Array(5).fill(null);for(const a of cell.sensors)v[a]=clamp(demand[a]+(noise()-.5)*c.observationNoise);return v;});
  const peers=cells.map((_,i)=>{
   const values=Array.from({length:5},()=>[]);
   if(network)for(const j of neighbours[i]){messages++;for(let a=0;a<5;a++)if(sensed[j][a]!==null)values[a].push(sensed[j][a]);}
   return values.map(xs=>({n:xs.length,mean:mean(xs),variance:variance(xs),agreement:xs.length?clamp(1-Math.sqrt(variance(xs))/.25):0}));
  });
  const proposals=[];
  for(let i=0;i<cells.length;i++){
   const cell=cells[i],u=[];
   for(let a=0;a<5;a++){
    if(sensed[i][a]!==null)cell.estimate[a]=.78*sensed[i][a]+.22*cell.estimate[a];
    
    const base=cell.estimate[a]+c.capabilityWeight*cell.capability[a]+.12*cell.q[a];
    const p=peers[i][a];let adjustment=0;
    if(network&&sensed[i][a]===null&&p.n>0){
     if(mode==="raw_peer")adjustment=.30*(p.mean-cell.estimate[a]);
     else{
      let confidence=clamp(p.n/(c.neighbours*2))*p.agreement;
      if(mode==="confidence_peer"||mode==="persistent_peer")confidence=confidence>=c.confidenceFloor?confidence:0;
      adjustment=clamp(c.peerWeight*confidence*(p.mean-cell.estimate[a])/.15,-c.maxPeerAdjustment,c.maxPeerAdjustment);
      if(mode==="persistent_peer"){
       const sign=p.mean>cell.estimate[a]?1:p.mean<cell.estimate[a]?-1:0;
       if(sign===0){cell.pendingSign[a]=0;cell.pendingCount[a]=0;}
       else if(sign===cell.pendingSign[a])cell.pendingCount[a]=Math.min(c.persistenceRequired,cell.pendingCount[a]+1);
       else{cell.pendingSign[a]=sign;cell.pendingCount[a]=1;}
       if(cell.pendingCount[a]<c.persistenceRequired)adjustment=0;
      }
     }
    }
    u.push(base+adjustment);cell.correctionTotal+=Math.abs(adjustment);if(adjustment!==0){cell.peerUses++;}
   }
   let action=u.indexOf(Math.max(...u));if(policy()<c.exploration)action=Math.floor(policy()*5);
   proposals.push(action);
  }
  const allocation=Array(5).fill(0);
  for(let i=0;i<cells.length;i++){
   const cell=cells[i],a=proposals[i],obs=sensed[i][a],reward=obs===null?cell.estimate[a]:obs;
   cell.q[a]+=c.learningRate*(reward-cell.q[a]);cell.action=a;cell.counts[a]++;cell.phaseCounts[phase][a]++;allocation[a]++;
  }
  const rates=norm(allocation),error=.5*rates.reduce((s,x,a)=>s+Math.abs(x-demand[a]),0),score=clamp(1-error);
  scores.push(score);phaseScores[phase].push(score);phaseErrors[phase].push(error);
 }
 const totals=Array(5).fill(0);for(const cell of cells)for(let a=0;a<5;a++)totals[a]+=cell.counts[a];
 const cellEnt=cells.map(x=>entropy(x.counts.map(v=>v/c.epochs))),dominant=Array(5).fill(0);
 for(const cell of cells)dominant[cell.counts.indexOf(Math.max(...cell.counts))]++;
 const roles=[0,1,2].map(p=>{const out=Array(5).fill(0);for(const cell of cells){const row=cell.phaseCounts[p];out[row.indexOf(Math.max(...row))]++;}return out;});
 const phaseChange=mean(cells.map(cell=>{const a=cell.phaseCounts.map(row=>row.indexOf(Math.max(...row)));return(Number(a[0]!==a[1])+Number(a[1]!==a[2]))/2;}));
 return {experiment:"E002.11",mode,seed:c.seed,meanScore:mean(scores),finalScore:mean(scores.slice(-20)),phaseScores:phaseScores.map(mean),phaseDemandError:phaseErrors.map(mean),phaseRoles:roles,actionDistribution:totals,withinCellSpecialization:1-mean(cellEnt),populationRoleDiversity:entropy(dominant),specializationQuality:(1-mean(cellEnt))*entropy(dominant),phaseRoleChangeRate:phaseChange,messages,peerUses:cells.reduce((s,x)=>s+x.peerUses,0),meanPeerCorrection:cells.reduce((s,x)=>s+x.correctionTotal,0)/Math.max(1,c.population*c.epochs*5)};
}
export function runSuite(options={}){return ["independent","raw_peer","bounded_peer","confidence_peer","persistent_peer"].map(mode=>runExperiment({...options,mode}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>11029+i),...options}={}){
 const modes=["independent","raw_peer","bounded_peer","confidence_peer","persistent_peer"];
 const results=modes.map(mode=>({mode,runs:seeds.map(seed=>runExperiment({...options,seed,mode}))}));
 const baseline=results[0].runs;
 return {experiment:"E002.11 bounded optional peer influence benchmark",seeds,conditions:results.map(({mode,runs})=>{
  const avg=k=>mean(runs.map(x=>x[k])),d=runs.map((x,i)=>x.meanScore-baseline[i].meanScore),dm=mean(d);
  return {mode,runs:runs.length,meanScore:avg("meanScore"),finalScore:avg("finalScore"),pairedDeltaVsIndependent:dm,pairedDeltaStdDev:Math.sqrt(mean(d.map(x=>(x-dm)**2))),withinCellSpecialization:avg("withinCellSpecialization"),populationRoleDiversity:avg("populationRoleDiversity"),specializationQuality:avg("specializationQuality"),phaseRoleChangeRate:avg("phaseRoleChangeRate"),messages:avg("messages"),peerUses:avg("peerUses"),meanPeerCorrection:avg("meanPeerCorrection"),phaseScores:[0,1,2].map(p=>mean(runs.map(x=>x.phaseScores[p])))};
 })};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){let cfg={};try{cfg=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}console.log(JSON.stringify({singleSeed:runSuite(cfg),benchmark:runBenchmark({...cfg,seeds:Array.from({length:25},(_,i)=>11029+i)})},null,2));}
