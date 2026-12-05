import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const GENOME_HASH = createHash("sha256").update("CELL-OS-E002.5-identical-genome").digest("hex");
const clamp = (x, lo=0, hi=1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
const normalise = xs => { const s=xs.reduce((a,b)=>a+b,0); return s ? xs.map(x=>x/s) : xs.map(()=>1/xs.length); };
function rng(seed) { let s=seed>>>0; return () => ((s=(1664525*s+1013904223)>>>0)/4294967296); }
function shuffle(xs, random) { const a=[...xs]; for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function makeDemand(epoch) {
  const phase = epoch < 120 ? 0 : epoch < 240 ? 1 : 2;
  const dominant = [0,1,2][phase];
  const base = [0.09,0.09,0.09,0.09,0.09]; base[dominant]=0.64;
  return normalise(base);
}
function makeNetwork(n, degree, topology, random) {
  if(topology==="none") return Array.from({length:n},()=>[]);
  if(topology==="ring") return Array.from({length:n},(_,i)=>Array.from({length:Math.min(degree,n-1)},(_,k)=>{const offset=Math.floor(k/2)+1;return {target:(i+(k%2===0?offset:-offset)+n)%n,trust:0.7};}));
  return Array.from({length:n},(_,i)=>shuffle(Array.from({length:n},(_,j)=>j).filter(j=>j!==i),random).slice(0,Math.min(degree,n-1)).map(target=>({target,trust:0.7})));
}
function entropy(counts) {
  const total=counts.reduce((a,b)=>a+b,0);
  if(!total) return 0;
  return -counts.reduce((h,c)=>{if(!c)return h;const p=c/total;return h+p*Math.log(p);},0)/Math.log(counts.length);
}
function movingMean(xs,end,width) { return mean(xs.slice(Math.max(0,end-width+1),end+1)); }

export function runExperiment(options={}) {
  const cfg={population:100,epochs:360,seed:5025,topology:"adaptive",neighbours:6,sensorsPerCell:2,
    learningRate:0.3,exploration:0.025,observationNoise:0.02,demandShockEpoch:160,removalFraction:0.25,
    recoveryWindow:5,baselineWindow:20,recoveryTolerance:0.05,probabilityFloor:0.015,...options};
  if(!Number.isInteger(cfg.population)||cfg.population<10) throw new Error("population must be an integer >= 10");
  if(!Number.isInteger(cfg.epochs)||cfg.epochs<280) throw new Error("epochs must be an integer >= 280");
  if(!["none","ring","random","adaptive"].includes(cfg.topology)) throw new Error("topology must be none, ring, random or adaptive");
  if(!Number.isInteger(cfg.sensorsPerCell)||cfg.sensorsPerCell<1||cfg.sensorsPerCell>ACTIONS.length) throw new Error("sensorsPerCell must be between 1 and 5");
  if(cfg.demandShockEpoch<cfg.baselineWindow||cfg.demandShockEpoch>=cfg.epochs-20) throw new Error("demandShockEpoch is outside the measurable range");
  const demandRng=rng(cfg.seed+11), sensorRng=rng(cfg.seed+23), networkRng=rng(cfg.seed+37), policyRng=rng(cfg.seed+53), shockRng=rng(cfg.seed+71);
  const cells=Array.from({length:cfg.population},(_,id)=>({id,genomeHash:GENOME_HASH,
    sensors:shuffle(ACTIONS.map((_,i)=>i),sensorRng).slice(0,cfg.sensorsPerCell),
    estimates:Array(ACTIONS.length).fill(0.2),counts:Array(ACTIONS.length).fill(0),
    preShockRoleCounts:Array(ACTIONS.length).fill(0),postShockRoleCounts:Array(ACTIONS.length).fill(0),
    observations:Array(ACTIONS.length).fill(null),active:true,removed:false}));
  const network=makeNetwork(cfg.population,cfg.neighbours,cfg.topology,networkRng);
  const removedIds=new Set(shuffle(cells.map(c=>c.id),shockRng).slice(0,Math.floor(cfg.population*cfg.removalFraction)));
  const scores=[],allocations=[],activeRates=[],demandHistory=[];
  let recoveryEpochs=null, preShockScore=null, shockApplied=false;
  for(let epoch=0;epoch<cfg.epochs;epoch++){
    const demand=makeDemand(epoch); demandHistory.push(demand);
    if(epoch===cfg.demandShockEpoch){shockApplied=true;for(const id of removedIds){cells[id].active=false;cells[id].removed=true;}}
    const observations=cells.map(c=>{
      const o=Array(ACTIONS.length).fill(null);
      if(!c.active)return o;
      for(const a of c.sensors)o[a]=clamp(demand[a]+(demandRng()-0.5)*cfg.observationNoise);
      return o;
    });
    const actions=cells.map((c,i)=>{
      if(!c.active)return -1;
      const estimates=[...c.estimates];
      for(const a of c.sensors) estimates[a]=0.72*observations[i][a]+0.28*c.estimates[a];
      if(cfg.topology!=="none"){
        const peerSum=Array(ACTIONS.length).fill(0),peerWeight=Array(ACTIONS.length).fill(0);
        for(const edge of network[i]){
          const peer=cells[edge.target]; if(!peer.active)continue;
          const weight=cfg.topology==="adaptive"?edge.trust:1;
          for(let a=0;a<ACTIONS.length;a++){const v=peer.observations[a];if(v!==null){peerSum[a]+=v*weight;peerWeight[a]+=weight;}}
        }
        for(let a=0;a<ACTIONS.length;a++)if(!c.sensors.includes(a)&&peerWeight[a]) estimates[a]=0.7*(peerSum[a]/peerWeight[a])+0.3*c.estimates[a];
      }
      if(policyRng()<cfg.exploration)return Math.floor(policyRng()*ACTIONS.length);
      const probs=normalise(estimates.map(x=>cfg.probabilityFloor+Math.pow(Math.max(0.001,x),1.6)));
      let draw=policyRng();for(let a=0;a<ACTIONS.length;a++){draw-=probs[a];if(draw<=0)return a;}return ACTIONS.length-1;
    });
    const counts=Array(ACTIONS.length).fill(0);for(const a of actions)if(a>=0)counts[a]++;
    const allocation=normalise(counts.map(x=>x+0.00001));
    const score=clamp(1-2.5*mean(allocation.map((x,a)=>Math.abs(x-demand[a]))));
    scores.push(score);allocations.push(allocation);activeRates.push(cells.filter(c=>c.active).length/cfg.population);
    for(let i=0;i<cells.length;i++){
      const c=cells[i];if(!c.active)continue;
      for(const a of c.sensors)c.estimates[a]+=cfg.learningRate*(observations[i][a]-c.estimates[a]);
      c.counts[actions[i]]++;if(epoch>=120&&epoch<cfg.demandShockEpoch)c.preShockRoleCounts[actions[i]]++;
      if(epoch>=180&&epoch<220)c.postShockRoleCounts[actions[i]]++;
      c.observations=observations[i];
    }
    if(cfg.topology==="adaptive"){
      for(let i=0;i<network.length;i++){
        if(!cells[i].active)continue;
        for(const edge of network[i]){
          const peer=cells[edge.target];if(!peer.active)continue;
          let compared=0,agreement=0;
          for(const a of cells[i].sensors)if(observations[i][a]!==null&&peer.observations[a]!==null){agreement+=1-Math.abs(observations[i][a]-peer.observations[a]);compared++;}
          if(compared)edge.trust=clamp(edge.trust+0.04*(agreement/compared-edge.trust),0.05,0.98);
        }
      }
    }
    if(epoch===cfg.demandShockEpoch-1)preShockScore=movingMean(scores,epoch,cfg.baselineWindow);
    if(shockApplied&&recoveryEpochs===null&&epoch>=cfg.demandShockEpoch+cfg.recoveryWindow-1){
      const current=movingMean(scores,epoch,cfg.recoveryWindow);
      if(preShockScore>0&&current>=preShockScore*(1-cfg.recoveryTolerance))recoveryEpochs=epoch-cfg.demandShockEpoch+1-cfg.recoveryWindow;
    }
  }
  const survivors=cells.filter(c=>!c.removed);
  const roleCounts=Array(ACTIONS.length).fill(0);
  const cellEntropies=survivors.map(c=>{const role=c.postShockRoleCounts.indexOf(Math.max(...c.postShockRoleCounts));roleCounts[role]++;return entropy(c.postShockRoleCounts);});
  const roleDiversity=entropy(roleCounts);
  const preRoles=survivors.map(c=>c.preShockRoleCounts.indexOf(Math.max(...c.preShockRoleCounts)));
  const postRoles=survivors.map(c=>c.postShockRoleCounts.indexOf(Math.max(...c.postShockRoleCounts)));
  const roleStability=mean(preRoles.map((r,i)=>r===postRoles[i]?1:0));
  const edges=network.flat();
  return {experiment:"E002.5",topology:cfg.topology,seed:cfg.seed,population:cfg.population,epochs:cfg.epochs,
    genomeCount:new Set(cells.map(c=>c.genomeHash)).size,removedCells:removedIds.size,
    preShockScore,postShockScore:mean(scores.slice(cfg.demandShockEpoch,cfg.demandShockEpoch+cfg.recoveryWindow)),
    finalScore:mean(scores.slice(-cfg.recoveryWindow)),recoveryEpochs,
    meanScore:mean(scores),minimumActiveRate:Math.min(...activeRates),finalActiveRate:activeRates.at(-1),
    roleCounts,roleDiversity,meanCellActionEntropy:mean(cellEntropies),
    specializationIndex:1-mean(cellEntropies),roleStability,
    meanConnectionTrust:mean(edges.map(e=>e.trust)),scores,allocations,demandHistory,activeRates};
}
export function runSuite(options={}) {return ["none","ring","random","adaptive"].map(topology=>runExperiment({...options,topology}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>5025+i),...options}={}) {
  const topologies=["none","ring","random","adaptive"];
  return {experiment:"E002.5 controlled shock benchmark",seeds,conditions:topologies.map(topology=>{
    const runs=seeds.map(seed=>runExperiment({...options,seed,topology}));
    const avg=key=>mean(runs.map(r=>r[key]).filter(Number.isFinite));
    const recoveries=runs.map(r=>r.recoveryEpochs).filter(x=>x!==null);
    return {topology,runs:runs.length,meanScore:avg("meanScore"),preShockScore:avg("preShockScore"),
      postShockScore:avg("postShockScore"),finalScore:avg("finalScore"),
      recoveryRate:recoveries.length/runs.length,meanRecoveryEpochs:recoveries.length?mean(recoveries):null,
      meanRoleDiversity:avg("roleDiversity"),meanSpecializationIndex:avg("specializationIndex"),
      meanRoleStability:avg("roleStability"),meanConnectionTrust:avg("meanConnectionTrust")};
  })};
}
if(process.argv[1]&&import.meta.url===new URL(`file://${process.argv[1]}`).href){
  let config={};try{config=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
  const summary=runBenchmark({...config,seeds:Array.from({length:25},(_,i)=>5025+i)});
  console.log(JSON.stringify({singleSeed:runSuite(config).map(({scores,allocations,demandHistory,activeRates,...r})=>r),benchmark:summary},null,2));
}
