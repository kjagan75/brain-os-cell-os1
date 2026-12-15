import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

const TRAIN=Array.from({length:24},(_,i)=>71001+i),VALID=Array.from({length:32},(_,i)=>72001+i),CONFIRM=Array.from({length:64},(_,i)=>73001+i);
const CONTEXTS=['standard-forward','standard-side','conveyor-forward','conveyor-side'];
const SCENARIOS=['stationary','subtle-abrupt','moderate-abrupt','gradual','delayed-state','recurring'];
const ADVERSE=SCENARIOS.filter(x=>x!=='stationary'),CATS=['expected','degraded','hazard'];
const MODELS=['window-scan','cusum','persistence','change-point'];
const REPRS=['full-categorical','coarse-hazard'];
const H=180,ONSET=70,THRESHOLDS=[1,1.5,2,2.5,3,4,5,6,8,10,12,15,18,22];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function draw(p,r){const x=r();let z=0;for(const c of CATS){z+=p[c];if(x<=z)return c;}return 'hazard';}
function baseline(c){return c.endsWith('side')?{expected:.62,degraded:.28,hazard:.10}:c.startsWith('conveyor')?{expected:.68,degraded:.24,hazard:.08}:{expected:.86,degraded:.12,hazard:.02};}
function target(c,kind){const b=baseline(c);if(kind==='subtle')return{expected:b.expected-.06,degraded:b.degraded+.035,hazard:b.hazard+.025};if(kind==='moderate')return{expected:b.expected-.22,degraded:b.degraded+.12,hazard:b.hazard+.10};return{expected:b.expected-.34,degraded:b.degraded+.19,hazard:b.hazard+.15};}
function mix(a,b,w){return Object.fromEntries(CATS.map(k=>[k,a[k]*(1-w)+b[k]*w]));}
function state(c,s,t){const b=baseline(c),sub=target(c,'subtle'),mod=target(c,'moderate'),sev=target(c,'severe');
 if(s==='stationary'||t<ONSET)return b;
 if(s==='subtle-abrupt')return sub;
 if(s==='moderate-abrupt')return mod;
 if(s==='gradual')return mix(b,mod,clamp((t-ONSET)/55,0,1));
 if(s==='delayed-state')return t<94?b:mix(b,mod,clamp((t-94)/12,0,1));
 if(s==='recurring')return(t>=70&&t<98)||(t>=130&&t<158)?mod:b;
 return sev;
}
function makeRows(seeds){const rows=[];for(const seed of seeds)for(const scenario of SCENARIOS)for(const context of CONTEXTS){const salt=[...scenario+'|'+context].reduce((n,ch)=>(n*33+ch.charCodeAt(0))>>>0,5381),r=rng(seed^salt);rows.push({seed,scenario,context,y:Array.from({length:H},(_,t)=>draw(state(context,scenario,t),r))});}return rows;}
const mapCat=(y,repr)=>repr==='full-categorical'?y:(y==='hazard'?'hazard':'nonhazard');
function isAltSample(s,t){if(s==='stationary')return false;if(s==='recurring')return(t>=70&&t<98)||(t>=130&&t<158);if(s==='delayed-state')return t>=94;return t>=ONSET;}
function counts(rows,repr){const out={};for(const c of CONTEXTS){out[c]={base:Object.fromEntries((repr==='full-categorical'?CATS:['nonhazard','hazard']).map(k=>[k,1])),alt:Object.fromEntries((repr==='full-categorical'?CATS:['nonhazard','hazard']).map(k=>[k,1]))};}
 for(const e of rows){for(let t=0;t<H;t++){const y=mapCat(e.y[t],repr);if(isAltSample(e.scenario,t))out[e.context].alt[y]++;else out[e.context].base[y]++;}}
 return Object.fromEntries(CONTEXTS.map(c=>{const z=out[c],keys=Object.keys(z.base),sum=a=>keys.reduce((s,k)=>s+a[k],0);return[c,{base:Object.fromEntries(keys.map(k=>[k,z.base[k]/sum(z.base)])),alt:Object.fromEntries(keys.map(k=>[k,z.alt[k]/sum(z.alt)]))}]}));}
function evidence(y,p){return Math.log(Math.max(1e-8,p.alt[y])/Math.max(1e-8,p.base[y]));}
function scoreRow(e,p,model){const ll=e.y.map(y=>evidence(mapCat(y,p.repr),p.params[e.context])),prefix=[0];for(const v of ll)prefix.push(prefix.at(-1)+v);const scores=Array(H).fill(0);
 let run=0,ewma=0;
 for(let t=0;t<H;t++){let best=0;
  if(model==='window-scan'){for(const w of [6,10,16,24,36,52]){const a=Math.max(0,t-w+1);best=Math.max(best,prefix[t+1]-prefix[a]-.15*Math.log(w));}}
  else if(model==='cusum'){run=Math.max(0,run+ll[t]);best=run;}
  else if(model==='persistence'){ewma=Math.max(0,.88*ewma+Math.max(-.8,ll[t]));best=ewma;}
  else {for(const w of [8,12,20,32,48]){const a=Math.max(0,t-w+1),n=t-a+1;best=Math.max(best,(prefix[t+1]-prefix[a])/(Math.sqrt(n))-.25*Math.log(n));}}
  scores[t]=best;
 }
 return scores;
}
function detect(scores,threshold){const alarms=[];let last=-99;for(let t=0;t<H;t++)if(scores[t]>=threshold&&t-last>=10){alarms.push(t);last=t;}return alarms;}
function onset(s){return s==='delayed-state'?94:ONSET;}
function segments(s){return s==='stationary'?[]:s==='recurring'?[[70,98],[130,158]]:[[onset(s),H]];}
function metrics(rows,p,model,threshold,cache){let nSeg=0,hits=0,delay=0,fa=0,statN=0,statFA=0,preN=0,preFA=0,recN=0,recH=0;const byScenario={},byContext={};
 for(const e of rows){const a=cache.get(e)||detect(scoreRow(e,p,model),threshold),segs=segments(e.scenario);const sc=byScenario[e.scenario]??={segments:0,hits:0,delay:0,episodes:0,falseEpisodes:0};sc.episodes++;
 const cx=byContext[e.context]??={stationaryN:0,stationaryFA:0,adverseN:0,preFA:0};
 if(e.scenario==='stationary'){statN++;cx.stationaryN++;if(a.length){statFA++;cx.stationaryFA++;}continue;}
 preN++;cx.adverseN++;if(a.some(t=>t<segs[0][0])){preFA++;cx.preFA++;}
 for(let i=0;i<segs.length;i++){nSeg++;sc.segments++;const hit=a.find(t=>t>=segs[i][0]&&t<segs[i][1]);if(hit!==undefined){hits++;sc.hits++;const d=hit-segs[i][0];delay+=d;sc.delay+=d;if(e.scenario==='recurring'&&i===1)recH++;}if(e.scenario==='recurring'&&i===1)recN++;}
 }
 for(const s of Object.values(byScenario)){s.detection=s.segments?s.hits/s.segments:null;s.meanDelay=s.hits?s.delay/s.hits:null;delete s.delay;}
 for(const c of Object.values(byContext)){c.stationaryRate=c.stationaryFA/Math.max(1,c.stationaryN);c.preShiftRate=c.preFA/Math.max(1,c.adverseN);}
 return{episodes:rows.length,adverseDetection:hits/Math.max(1,nSeg),meanDelay:hits?delay/hits:H,stationaryFalseAlarm:statFA/Math.max(1,statN),preShiftFalseAlarm:preFA/Math.max(1,preN),recurrence:recH/Math.max(1,recN),segments:nSeg,hits,stationaryN:statN,statFA,preN,preFA,byScenario,byContext};}
function select(rows,p,model){const table=THRESHOLDS.map(t=>{const cache=new Map(rows.map(e=>[e,detect(scoreRow(e,p,model),t)]));return{threshold:t,m:metrics(rows,p,model,t,cache)};});
 const feasible=table.filter(x=>CONTEXTS.every(c=>x.m.byContext[c].stationaryRate<=.05&&x.m.byContext[c].preShiftRate<=.05));const pool=feasible.length?feasible:table;
 const worst=m=>Math.max(...CONTEXTS.flatMap(c=>[m.byContext[c].stationaryRate,m.byContext[c].preShiftRate]));
 pool.sort((a,b)=>{if(!feasible.length&&Math.abs(worst(a.m)-worst(b.m))>1e-12)return worst(a.m)-worst(b.m);return b.m.adverseDetection-a.m.adverseDetection||a.m.meanDelay-b.m.meanDelay;});
 return{threshold:pool[0].threshold,validationFeasible:!!feasible.length,validation:pool[0].m,worstContextFalseAlarm:worst(pool[0].m)};}
function pct(a,p){const s=[...a].sort((x,y)=>x-y),q=(s.length-1)*p,l=Math.floor(q),h=Math.ceil(q);return s[l]+(s[h]-s[l])*(q-l);}
function ci(vals,seed){let x=seed>>>0;const rand=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};const b=[];for(let k=0;k<2000;k++){let z=0;for(let i=0;i<vals.length;i++)z+=vals[Math.floor(rand()*vals.length)];b.push(z/vals.length);}return{lower95:pct(b,.025),upper95:pct(b,.975),replicates:2000,clusters:vals.length};}
function fitRepresentation(rows,repr){return{repr,params:counts(rows,repr)};}
export function runG1E({outputPath=resolve('artifacts/m15-3-6g1e-root-cause-report.json')}={}){const all=[...TRAIN,...VALID,...CONFIRM];if(new Set(all).size!==all.length||all.some(x=>x>=19501&&x<=19600))throw Error('partition leakage');const train=makeRows(TRAIN),validation=makeRows(VALID),confirmation=makeRows(CONFIRM),results={};
 for(const repr of REPRS){const p=fitRepresentation(train,repr);for(const model of MODELS){const key=repr+'|'+model,sel=select(validation,p,model),cache=new Map(confirmation.map(e=>[e,detect(scoreRow(e,p,model),sel.threshold)])),m=metrics(confirmation,p,model,sel.threshold,cache);
 const seedRows=CONFIRM.map(seed=>{const r=metrics(confirmation.filter(e=>e.seed===seed),p,model,sel.threshold,new Map(confirmation.filter(e=>e.seed===seed).map(e=>[e,cache.get(e)])));return{seed,detection:r.adverseDetection,delay:r.meanDelay,stationaryFA:r.stationaryFalseAlarm,preShiftFA:r.preShiftFalseAlarm,recurrence:r.recurrence};});
 const keys=['detection','delay','stationaryFA','preShiftFA','recurrence'],cis={};for(let i=0;i<keys.length;i++){const k=keys[i],field={detection:'detection',delay:'delay',stationaryFA:'stationaryFA',preShiftFA:'preShiftFA',recurrence:'recurrence'}[k],v=seedRows.map(x=>x[field]);cis[k]={point:v.reduce((a,b)=>a+b,0)/v.length,...ci(v,811001+i*71)};}
 results[key]={representation:repr,model,selection:sel,confirmation:m,seedRows,confidenceIntervals:cis,promotable:false};}}
 const paired={};const keys=Object.keys(results);for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){const a=results[keys[i]].seedRows,b=results[keys[j]].seedRows,d=a.map((x,k)=>x.detection-b[k].detection);paired[keys[i]+' minus '+keys[j]]={meanDetectionDifference:d.reduce((s,v)=>s+v,0)/d.length,ci:ci(d,821001+i*101+j)};}
 const report={schema:'m15.3.6g1e-v1',milestone:'M15.3.6G.1E',design:{trainSeeds:TRAIN,validationSeeds:VALID,confirmationSeeds:CONFIRM,contexts:CONTEXTS,scenarios:SCENARIOS,horizon:H,pairedTrajectories:true,prototypesFitOnTrainingOnly:true,thresholdsSelectedOnValidationOnly:true,confirmationUsedForTuning:false,finalTest19501to19600Accessed:false},factorial:{representations:REPRS,models:MODELS,candidateCount:Object.keys(results).length},results,pairedDetectionDifferences:paired,identifiability:{note:'Representation information is compared by retaining all three outcome categories versus collapsing degraded and expected into nonhazard. This is a controlled information-loss ablation, not a proof of real-world observability.',limitations:['Synthetic categorical streams only; no real-world validity claim.','Training prototypes use labelled synthetic regimes.','Temporal models are simplified online evidence accumulators, not full Bayesian latent-state inference.','Change-point scan is a penalised retrospective window scan over past observations.','The delayed-state regime has a latent onset at step 70 and observable distributional effect beginning at step 94.','Thresholds are selected on validation only; confirmation is never used for tuning.','No planner integration, persistence changes or production learning.']},selection:{acceptanceTargetsNotChanged:true,promotionAllowed:false,reason:'This milestone is root-cause diagnosis and model comparison, not promotion.'}};
 mkdirSync(dirname(outputPath),{recursive:true});writeFileSync(outputPath,JSON.stringify(report,null,2)+'\n');return report;}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){const r=runG1E();console.log(JSON.stringify({candidates:Object.fromEntries(Object.entries(r.results).map(([k,v])=>[k,{threshold:v.selection.threshold,validationFeasible:v.selection.validationFeasible,confirmation:v.confirmation,ci:v.confidenceIntervals}])),factorial:r.factorial},null,2));}
