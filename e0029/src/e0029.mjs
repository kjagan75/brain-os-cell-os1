import { readFileSync } from "node:fs";

export const RESOURCES = ["compute", "memory", "communication", "coordination", "maintenance"];
export function isCommitmentValid(commitment, epoch, ttl) {
  return commitment?.action !== null && commitment?.action !== undefined && Number.isInteger(commitment?.createdAt) && Number.isInteger(commitment?.until) && epoch <= commitment.until && epoch - commitment.createdAt <= ttl;
}
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const normalise = xs => { const s = xs.reduce((a, b) => a + b, 0); return s ? xs.map(x => x / s) : xs.map(() => 1 / xs.length); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (1664525 * s + 1013904223) >>> 0) / 4294967296); }
function shuffle(xs, random) { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function entropy(xs) { const total = xs.reduce((a, b) => a + b, 0); if (!total) return 0; return -xs.reduce((h, x) => { if (!x) return h; const p = x / total; return h + p * Math.log(p); }, 0) / Math.log(xs.length); }

export function demandAt(epoch, phaseLength = 120) {
  return [
    [0.36, 0.25, 0.17, 0.13, 0.09],
    [0.10, 0.36, 0.25, 0.17, 0.12],
    [0.12, 0.10, 0.36, 0.25, 0.17]
  ][Math.floor(epoch / phaseLength) % 3];
}
function validate(options) {
  const cfg = { population: 100, epochs: 360, phaseLength: 120, seed: 9029, neighbours: 4,
    sensorsPerCell: 2, learningRate: 0.16, exploration: 0.025, observationNoise: 0.02,
    deficitRate: 0.12, deficitWeight: 0.55, capabilityWeight: 0.10,
    commitmentTtl: 4, confidenceDecay: 0.78, acknowledgementThreshold: 0.18,
    reservationWeight: 0.16, temperature: 7, ...options };
  if (!Number.isInteger(cfg.population) || cfg.population < 10) throw new Error("population must be an integer >= 10");
  if (!Number.isInteger(cfg.phaseLength) || cfg.phaseLength < 10) throw new Error("phaseLength must be an integer >= 10");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < cfg.phaseLength * 3) throw new Error("epochs must cover at least three demand phases");
  if (!Number.isInteger(cfg.neighbours) || cfg.neighbours < 1 || cfg.neighbours >= cfg.population / 2) throw new Error("invalid neighbours");
  if (!Number.isInteger(cfg.commitmentTtl) || cfg.commitmentTtl < 1 || cfg.commitmentTtl > 20) throw new Error("commitmentTtl must be 1..20");
  if (!["independent", "naive", "confidence", "confidence_no_ack"].includes(cfg.mode ?? "confidence")) throw new Error("invalid mode");
  return cfg;
}
function makeCells(cfg, random) {
  return Array.from({ length: cfg.population }, (_, id) => {
    const sensors = shuffle([0,1,2,3,4], random).slice(0, cfg.sensorsPerCell);
    const capability = Array.from({length:5}, (_, a) => sensors.includes(a) ? 0.75 + random()*0.25 : 0.35 + random()*0.25);
    return { id, sensors, capability, estimate:Array(5).fill(0.2), q:Array(5).fill(0.2),
      deficit:Array(5).fill(0), lastAction:Math.floor(random()*5), lastActionEpoch:-999, commitmentAction:null, commitmentEpoch:-999, commitmentUntil:-1,
      actionCounts:Array(5).fill(0), phaseCounts:Array.from({length:3},()=>Array(5).fill(0)),
      reservations:Array(5).fill(0), acknowledgements:0 };
  });
}
function neighboursOf(i, cfg) {
  const ids = new Set();
  for(let d=1; d<=cfg.neighbours; d++){ids.add((i-d+cfg.population)%cfg.population);ids.add((i+d)%cfg.population);}
  return [...ids];
}
function runOne(cfg) {
  const random=rng(cfg.seed+901), noise=rng(cfg.seed+1009), policy=rng(cfg.seed+1103);
  const cells=makeCells(cfg,random), history=[], phaseScores=[[],[],[]], phaseErrors=[[],[],[]];
  const mode=cfg.mode??"confidence", network=mode!=="independent", advanced=mode==="confidence"||mode==="confidence_no_ack";
  let messages=0, acknowledgements=0, expired=0;
  const neighbours=cells.map((_,i)=>neighboursOf(i,cfg));
  for(let epoch=0;epoch<cfg.epochs;epoch++){
    const phase=Math.floor(epoch/cfg.phaseLength)%3, demand=demandAt(epoch,cfg.phaseLength);
    const observations=cells.map(c=>{const row=Array(5).fill(null);for(const a of c.sensors)row[a]=clamp(demand[a]+(noise()-0.5)*cfg.observationNoise);return row;});
    const ads=cells.map(c=>({action:isCommitmentValid({action:c.commitmentAction,createdAt:c.commitmentEpoch,until:c.commitmentUntil},epoch,cfg.commitmentTtl)?c.commitmentAction:null,expired:c.commitmentAction!==null&&c.commitmentUntil<epoch,age:epoch-c.commitmentEpoch,
      confidence:clamp(c.commitmentEpoch<0?0:Math.pow(cfg.confidenceDecay,epoch-c.commitmentEpoch)),
      capacity:c.commitmentAction===null?0:c.capability[c.commitmentAction], capability:[...c.capability], sensed:observations[c.id]}));
    const local= cells.map((c,i)=>{
      const supply=Array(5).fill(0), demandSignals=Array.from({length:5},()=>[]), valid=Array(5).fill(0);
      if(network) for(const j of neighbours[i]){
        const ad=ads[j]; messages++;
        if(ad.action!==null && ad.age<=cfg.commitmentTtl && ad.confidence>0.05){
          supply[ad.action]+=ad.capacity*(advanced?ad.confidence:1);
          valid[ad.action]++;
        } else if(ad.expired) expired++;
        for(let a=0;a<5;a++)if(ad.sensed[a]!==null)demandSignals[a].push(ad.sensed[a]);
      }
      return {supply,demandSignals,valid};
    });
    const proposals=[];
    for(let i=0;i<cells.length;i++){
      const c=cells[i], peer=local[i];
      for(let a=0;a<5;a++){
        if(observations[i][a]!==null)c.estimate[a]=0.7*observations[i][a]+0.3*c.estimate[a];
        else if(peer.demandSignals[a].length)c.estimate[a]=0.65*mean(peer.demandSignals[a])+0.35*c.estimate[a];
        if(advanced){
          const supplyRate=peer.supply[a]/Math.max(1,neighbours[i].length);
          const deficit=clamp(c.estimate[a]-supplyRate,-0.5,0.5);
          c.deficit[a]=clamp(c.deficit[a]+cfg.deficitRate*(deficit-c.deficit[a]),-0.5,0.5);
        } else c.deficit[a]=0;
      }
      const utilities=c.estimate.map((d,a)=>{
        const deficit=advanced?cfg.deficitWeight*c.deficit[a]:mode==="naive"?0.65*(1-peer.supply[a]/Math.max(1,neighbours[i].length)):0;
        const reservation=mode==="confidence"&&peer.valid[a]>0?cfg.reservationWeight*Math.min(1,peer.valid[a]/Math.max(1,neighbours[i].length)):0;
        return Math.max(0.001,d+deficit+reservation+cfg.capabilityWeight*c.capability[a]+0.12*c.q[a]);
      });
      let action;
      if(policy()<cfg.exploration)action=Math.floor(policy()*5);
      else{
        const weights=normalise(utilities.map(x=>Math.exp(Math.min(20,x*cfg.temperature))));
        let draw=policy(),chosen=4;for(let a=0;a<5;a++){draw-=weights[a];if(draw<=0){chosen=a;break;}}action=chosen;
      }
      proposals.push(action);
    }
    const accepted=proposals.map((action,i)=>{
      if(!advanced||mode==="confidence_no_ack")return false;
      let votes=0;
      for(const j of neighbours[i]){
        const peer=cells[j], estimate=peer.estimate[action], supply=local[j].supply[action]/Math.max(1,neighbours[j].length);
        if(estimate-supply>cfg.acknowledgementThreshold && peer.capability[action]>=0.55)votes++;
      }
      acknowledgements+=votes;
      return votes>0;
    });
    const allocation=Array(5).fill(0);
    for(let i=0;i<cells.length;i++){
      const c=cells[i],action=proposals[i],obs=observations[i][action];
      const reward=obs===null?c.estimate[action]:obs;
      c.q[action]+=cfg.learningRate*(reward-c.q[action]);
      c.lastAction=action;c.lastActionEpoch=epoch;c.actionCounts[action]++;c.phaseCounts[phase][action]++;allocation[action]++;
      c.reservations[action]=accepted[i]?1:0;
      if(mode==="naive" || mode==="confidence_no_ack" || accepted[i]){
        c.commitmentAction=action;c.commitmentEpoch=epoch;c.commitmentUntil=epoch+cfg.commitmentTtl;
      }
    }
    const rates=normalise(allocation),error=0.5*rates.reduce((s,x,a)=>s+Math.abs(x-demand[a]),0);
    const score=clamp(1-error);
    history.push(score);phaseScores[phase].push(score);phaseErrors[phase].push(error);
  }
  const actionCounts=Array(5).fill(0);for(const c of cells)for(let a=0;a<5;a++)actionCounts[a]+=c.actionCounts[a];
  const cellEntropy=cells.map(c=>entropy(c.actionCounts.map(x=>x/cfg.epochs)));
  const dominant=Array(5).fill(0);for(const c of cells)dominant[c.actionCounts.indexOf(Math.max(...c.actionCounts))]++;
  const phaseRoles=[0,1,2].map(p=>{const counts=Array(5).fill(0);for(const c of cells){const row=c.phaseCounts[p];counts[row.indexOf(Math.max(...row))]++;}return counts;});
  const roleChange=mean(cells.map(c=>{const r=c.phaseCounts.map(row=>row.indexOf(Math.max(...row)));return(Number(r[0]!==r[1])+Number(r[1]!==r[2]))/2;}));
  const ackRate=acknowledgements/Math.max(1,messages);
  return {experiment:"E002.9",mode,seed:cfg.seed,meanScore:mean(history),finalScore:mean(history.slice(-20)),
    phaseScores:phaseScores.map(mean),phaseDemandError:phaseErrors.map(mean),phaseRoles,actionDistribution:actionCounts,
    withinCellSpecialization:1-mean(cellEntropy),populationRoleDiversity:entropy(dominant),
    specializationQuality:(1-mean(cellEntropy))*entropy(dominant),phaseRoleChangeRate:roleChange,
    messageCount:messages,expiredCommitments:expired,acknowledgements,acknowledgementRate:ackRate};
}
export function runExperiment(options={}){return runOne(validate(options));}
export function runSuite(options={}){return ["independent","naive","confidence","confidence_no_ack"].map(mode=>runExperiment({...options,mode}));}
export function runBenchmark({seeds=Array.from({length:25},(_,i)=>9029+i),...options}={}){
  const modes=["independent","naive","confidence","confidence_no_ack"];
  return {experiment:"E002.9 confidence and reservation protocol benchmark",seeds,conditions:modes.map(mode=>{
    const runs=seeds.map(seed=>runExperiment({...options,seed,mode})),avg=k=>mean(runs.map(r=>r[k]));
    return {mode,runs:runs.length,meanScore:avg("meanScore"),finalScore:avg("finalScore"),
      withinCellSpecialization:avg("withinCellSpecialization"),populationRoleDiversity:avg("populationRoleDiversity"),
      specializationQuality:avg("specializationQuality"),phaseRoleChangeRate:avg("phaseRoleChangeRate"),
      acknowledgementRate:avg("acknowledgementRate"),expiredCommitments:avg("expiredCommitments"),
      phaseScores:[0,1,2].map(p=>mean(runs.map(r=>r.phaseScores[p])))};
  })};
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  let config={};try{config=JSON.parse(readFileSync(new URL("../config/default.json",import.meta.url),"utf8"));}catch{}
  console.log(JSON.stringify({singleSeed:runSuite(config),benchmark:runBenchmark({...config,seeds:Array.from({length:25},(_,i)=>9029+i)})},null,2));
}
