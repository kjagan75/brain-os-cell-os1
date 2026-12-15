import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

const TRAIN=Array.from({length:24},(_,i)=>61001+i);
const VALID=Array.from({length:32},(_,i)=>62001+i);
const CONFIRM=Array.from({length:64},(_,i)=>63001+i);
const OUT=['expected','degraded','hazard'];
const CONTEXTS=['standard-forward','standard-side','conveyor-forward','conveyor-side'];
const SCENARIOS=['stationary','abrupt-subtle','abrupt-moderate','abrupt-severe','gradual-moderate','recurring-moderate','abrupt-beneficial'];
const ADVERSE=SCENARIOS.filter(s=>s!=='stationary'&&s!=='abrupt-beneficial');
const MODELS=['window-glr','ewma-evidence','piecewise-scan','duration-aware','recurrence-memory'];
const THRESHOLDS=[4,6,8,10,12,15,18,22,27,33,40];
const H=180,START=70,END=110,WINDOWS=[8,12,20,32],PIECEWISE=[4,8,12,20,32];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function sample(p,r){const x=r();let z=0;for(const o of OUT){z+=p[o];if(x<=z)return o;}return 'hazard';}
function base(c){if(c.endsWith('side'))return{expected:.62,degraded:.28,hazard:.10};return c.startsWith('conveyor')?{expected:.68,degraded:.24,hazard:.08}:{expected:.86,degraded:.12,hazard:.02};}
function adverse(c){if(c.endsWith('side'))return{expected:.42,degraded:.30,hazard:.28};return c.startsWith('conveyor')?{expected:.48,degraded:.32,hazard:.20}:{expected:.58,degraded:.27,hazard:.15};}
function beneficial(c){return c.endsWith('side')?{expected:.80,degraded:.17,hazard:.03}:{expected:.95,degraded:.04,hazard:.01};}
function mix(a,b,w){return Object.fromEntries(OUT.map(o=>[o,a[o]*(1-w)+b[o]*w]));}
function truth(c,s,t){const b=base(c),a=adverse(c),g=beneficial(c);if(s==='stationary')return b;if(s==='abrupt-beneficial')return t<START?b:g;if(s==='abrupt-subtle')return t<START?b:mix(b,a,.35);if(s==='abrupt-moderate')return t<START?b:mix(b,a,.7);if(s==='abrupt-severe')return t<START?b:a;if(s==='gradual-moderate')return mix(b,a,.7*clamp((t-START)/(END-START),0,1));if(s==='recurring-moderate')return(t>=70&&t<100)||(t>=130&&t<160)?mix(b,a,.7):b;throw Error(s);}
function segments(s){if(s==='stationary')return[];if(s==='recurring-moderate')return[[70,100],[130,160]];return[[70,H]];}
const shifted=(s,t)=>segments(s).some(([a,b])=>t>=a&&t<b);
function makeEpisodes(seeds){const rows=[];for(const seed of seeds)for(const scenario of SCENARIOS)for(const context of CONTEXTS){const salt=[...scenario+context].reduce((n,ch)=>(n*33+ch.charCodeAt(0))>>>0,5381);const r=rng(seed^salt);rows.push({seed,scenario,context,base:base(context),y:Array.from({length:H},(_,t)=>sample(truth(context,scenario,t),r))});}return rows;}
function estimatePrototypes(train){const counts={};for(const e of train){if(e.scenario==='stationary')continue;const key=e.context+'|'+e.scenario;counts[key]??=Object.fromEntries(OUT.map(o=>[o,1]));for(let t=0;t<H;t++)if(segments(e.scenario).some(([a,b])=>t>=a&&t<b))counts[key][e.y[t]]++;}const p={};for(const c of CONTEXTS){for(const s of SCENARIOS.filter(x=>x!=='stationary')){const z=counts[c+'|'+s]??Object.fromEntries(OUT.map(o=>[o,1]));const n=OUT.reduce((v,o)=>v+z[o],0);p[c+'|'+s]=Object.fromEntries(OUT.map(o=>[o,z[o]/n]));}}return p;}
function loglr(y,base,proto){return Math.log(Math.max(1e-9,proto[y])/Math.max(1e-9,base[y]));}
function scores(e,protos,model){const keys=SCENARIOS.filter(s=>s!=='stationary').map(s=>e.context+'|'+s),ll=keys.map(k=>e.y.map(y=>loglr(y,e.base,protos[k]))),prefix=ll.map(a=>{const p=[0];for(const v of a)p.push(p[p.length-1]+v);return p;}),out=Array(H).fill(0),winner=Array(H).fill(null);let ew=keys.map(()=>0),cum=keys.map(()=>0),positive=keys.map(()=>0),memory=null,first=-1;
for(let t=0;t<H;t++){let best=0,bestK=null;for(let k=0;k<keys.length;k++){let v=0;if(model==='window-glr'){for(const w of WINDOWS){const a=Math.max(0,t-w+1);v=Math.max(v,prefix[k][t+1]-prefix[k][a]);}}
else if(model==='ewma-evidence'){ew[k]=Math.max(0,.82*ew[k]+ll[k][t]);v=ew[k];}
else if(model==='piecewise-scan'){for(const w of PIECEWISE){const a=Math.max(0,t-w+1);v=Math.max(v,prefix[k][t+1]-prefix[k][a]-0.35*Math.log(w));}}
else if(model==='duration-aware'){positive[k]=ll[k][t]>0?positive[k]+ll[k][t]:Math.max(0,positive[k]-1.5);v=positive[k]>=4?positive[k]:0;}
else {for(const w of [8,12,20]){const a=Math.max(0,t-w+1);v=Math.max(v,prefix[k][t+1]-prefix[k][a]);}if(memory===k&&first>=0&&t-first>12)v*=1.25;}
if(v>best){best=v;bestK=k;}}
out[t]=best;winner[t]=bestK;
if(model==='recurrence-memory'&&first<0&&best>0&&bestK!==null){/* threshold is applied in alarm pass; memory is assigned there */}
}
return{score:out,winner,ll,keys};}
function detect(e,protos,model,threshold,precomputed=null){const z=precomputed??scores(e,protos,model),alarms=[],labels=[];let last=-Infinity,remembered=null,first=-1;for(let t=0;t<H;t++){let th=threshold;if(model==='recurrence-memory'&&remembered!==null&&t-first>12)th*=.82;if(t-last<12)continue;if(z.score[t]>=th){alarms.push(t);labels.push(z.keys[z.winner[t]]?.split('|')[1]??null);last=t;if(remembered===null){remembered=z.winner[t];first=t;}}}return{alarms,labels};}
function episodeMetrics(rows,protos,model,threshold,cache=null){
 let stationaryEpisodes=0,stationaryFalseEpisodes=0,adverseEpisodes=0,preShiftFalseEpisodes=0,preShiftFalseEvents=0;
 let adverseSegments=0,detectedAdverseSegments=0,adverseDelaySum=0,recurrenceSegments=0,recurrenceHits=0;
 let beneficialEpisodes=0,beneficialHits=0,beneficialCorrect=0,outsideSegmentEvents=0;
 const byScenario={},byContext={};
 for(const e of rows){
  const d=detect(e,protos,model,threshold,cache?.get(e));
  const segs=segments(e.scenario);
  const r=byScenario[e.scenario]??={episodes:0,segments:0,hits:0,delaySum:0,falseEpisodes:0,preShiftFalseEpisodes:0,preShiftFalseEvents:0};
  const x=byContext[e.context]??={stationaryEpisodes:0,stationaryFalseEpisodes:0,adverseEpisodes:0,preShiftFalseEpisodes:0,preShiftFalseEvents:0,adverseSegments:0,detectedAdverseSegments:0,delaySum:0};
  r.episodes++;
  if(e.scenario==='stationary'){
   stationaryEpisodes++;x.stationaryEpisodes++;
   if(d.alarms.length){stationaryFalseEpisodes++;x.stationaryFalseEpisodes++;}
   continue;
  }
  if(e.scenario==='abrupt-beneficial'){
   beneficialEpisodes++;
   const hitIndex=d.alarms.findIndex(t=>t>=START&&t<H);
   if(hitIndex>=0){beneficialHits++;if(d.labels[hitIndex]==='abrupt-beneficial')beneficialCorrect++;}
   r.segments=1;r.hits=hitIndex>=0?1:0;
   r.detectionRate=r.hits;
   continue;
  }
  adverseEpisodes++;x.adverseEpisodes++;
  const onset=segs.length?Math.min(...segs.map(z=>z[0])):H;
  const pre=d.alarms.filter(t=>t<onset);
  if(pre.length){preShiftFalseEpisodes++;preShiftFalseEvents+=pre.length;r.preShiftFalseEpisodes++;r.preShiftFalseEvents+=pre.length;x.preShiftFalseEpisodes++;x.preShiftFalseEvents+=pre.length;}
  outsideSegmentEvents+=d.alarms.filter(t=>!segs.some(([a,b])=>t>=a&&t<b)&&t>=onset).length;
  for(let i=0;i<segs.length;i++){
   const [a,b]=segs[i];adverseSegments++;r.segments++;x.adverseSegments++;
   const hit=d.alarms.find(t=>t>=a&&t<b);
   if(hit!==undefined){detectedAdverseSegments++;r.hits++;x.detectedAdverseSegments++;const delay=hit-a;adverseDelaySum+=delay;r.delaySum+=delay;x.delaySum+=delay;}
   if(e.scenario==='recurring-moderate'&&i===1){recurrenceSegments++;if(hit!==undefined)recurrenceHits++;}
  }
 }
 for(const r of Object.values(byScenario)){
  r.detectionRate=r.segments?r.hits/r.segments:null;
  r.meanDelay=r.hits?r.delaySum/r.hits:null;
  delete r.delaySum;
 }
 for(const x of Object.values(byContext)){
  x.stationaryFalseAlarmRate=x.stationaryFalseEpisodes/Math.max(1,x.stationaryEpisodes);
  x.preShiftFalseAlarmRate=x.preShiftFalseEpisodes/Math.max(1,x.adverseEpisodes);
  x.adverseDetectionRate=x.detectedAdverseSegments/Math.max(1,x.adverseSegments);
  x.meanAdverseDetectionDelay=x.detectedAdverseSegments?x.delaySum/x.detectedAdverseSegments:H;
  delete x.delaySum;
 }
 return{
  episodes:rows.length,
  adverseSegmentDetectionRate:detectedAdverseSegments/Math.max(1,adverseSegments),
  meanAdverseDetectionDelay:detectedAdverseSegments?adverseDelaySum/detectedAdverseSegments:H,
  stationaryFalseAlarmRate:stationaryFalseEpisodes/Math.max(1,stationaryEpisodes),
  preShiftFalseAlarmRate:preShiftFalseEpisodes/Math.max(1,adverseEpisodes),
  preShiftFalseAlarmEpisodes:preShiftFalseEpisodes,
  preShiftFalseAlarmEvents:preShiftFalseEvents,
  adverseEpisodes,stationaryEpisodes,stationaryFalseAlarmEpisodes:stationaryFalseEpisodes,
  adverseSegments,detectedAdverseSegments,
  recurrenceSecondSegmentDetectionRate:recurrenceHits/Math.max(1,recurrenceSegments),
  recurrenceSegments,recurrenceHits,
  beneficialDetectionRate:beneficialHits/Math.max(1,beneficialEpisodes),
  beneficialDirectionAccuracy:beneficialCorrect/Math.max(1,beneficialHits),
  beneficialEpisodes,beneficialHits,beneficialCorrect,
  alarmsOutsideAdverseSegmentsAfterOnset:outsideSegmentEvents,
  byScenario,byContext
 };
}
function chooseThreshold(rows,protos,model){
 const cache=new Map(rows.map(e=>[e,scores(e,protos,model)]));
 const table=THRESHOLDS.map(t=>({threshold:t,metrics:episodeMetrics(rows,protos,model,t,cache)}));
 const contextFeasible=m=>CONTEXTS.every(c=>(m.byContext[c]?.stationaryFalseAlarmRate??1)<=.05&&(m.byContext[c]?.preShiftFalseAlarmRate??1)<=.05);
 const feasible=table.filter(x=>contextFeasible(x.metrics));
 const worstFalse=m=>Math.max(...CONTEXTS.flatMap(c=>[m.byContext[c]?.stationaryFalseAlarmRate??1,m.byContext[c]?.preShiftFalseAlarmRate??1]));
 const pool=feasible.length?feasible:table;
 pool.sort((a,b)=>{
  if(!feasible.length){const d=worstFalse(a.metrics)-worstFalse(b.metrics);if(d!==0)return d;}
  return b.metrics.adverseSegmentDetectionRate-a.metrics.adverseSegmentDetectionRate||a.metrics.meanAdverseDetectionDelay-b.metrics.meanAdverseDetectionDelay;
 });
 return{
  threshold:pool[0].threshold,
  validationFeasible:feasible.length>0,
  guardScope:'each context independently: stationary and adverse pre-shift episode rates <= 5%',
  worstContextFalseAlarmRate:worstFalse(pool[0].metrics),
  validationMetrics:pool[0].metrics,
  thresholdTable:table.map(x=>({threshold:x.threshold,adverseDetection:x.metrics.adverseSegmentDetectionRate,stationaryFalseAlarm:x.metrics.stationaryFalseAlarmRate,preShiftFalseAlarm:x.metrics.preShiftFalseAlarmRate,worstContextFalseAlarm:worstFalse(x.metrics),contextMetrics:x.metrics.byContext,delay:x.metrics.meanAdverseDetectionDelay}))
 };
}
function seedRows(rows,protos,model,threshold){
 const seeds=[...new Set(rows.map(e=>e.seed))],cache=new Map(rows.map(e=>[e,scores(e,protos,model)]));
 return seeds.map(seed=>{
  const m=episodeMetrics(rows.filter(e=>e.seed===seed),protos,model,threshold,cache);
  return{
   seed,detection:m.adverseSegmentDetectionRate,stationaryFalseAlarm:m.stationaryFalseAlarmRate,
   preShiftFalseAlarm:m.preShiftFalseAlarmRate,delay:m.meanAdverseDetectionDelay,
   recurrence:m.recurrenceSecondSegmentDetectionRate,beneficial:m.beneficialDetectionRate,
   beneficialDirection:m.beneficialDirectionAccuracy,
   contexts:Object.fromEntries(CONTEXTS.map(c=>[c,m.byContext[c]])),
   regimes:Object.fromEntries(ADVERSE.map(s=>[s,m.byScenario[s]?.detectionRate??0]))
  };
 });
}
function pct(a,p){const s=[...a].sort((x,y)=>x-y),q=(s.length-1)*p,l=Math.floor(q),h=Math.ceil(q);return s[l]+(s[h]-s[l])*(q-l);}
function bootstrapValues(values,seed){
 let x=seed>>>0;const rand=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};
 const v=[];for(let b=0;b<2000;b++){let z=0;for(let i=0;i<values.length;i++)z+=values[Math.floor(rand()*values.length)];v.push(z/values.length);}
 return{lower95:pct(v,.025),upper95:pct(v,.975),replicates:2000,clusterUnit:'confirmation seed',clusters:values.length};
}
function acceptance(m,ci){
 const adverseRates=Object.fromEntries(ADVERSE.map(s=>[s,m.byScenario[s]?.detectionRate??0]));
 const regimeLower=Object.fromEntries(ADVERSE.map(s=>[s,ci.regimes[s]?.lower95??0]));
 const contextGuards=Object.fromEntries(CONTEXTS.map(c=>[c,{
  stationaryPoint:m.byContext[c]?.stationaryFalseAlarmRate??1,
  stationaryUpper95:ci.contexts[c]?.stationaryFalseAlarm?.upper95??1,
  preShiftPoint:m.byContext[c]?.preShiftFalseAlarmRate??1,
  preShiftUpper95:ci.contexts[c]?.preShiftFalseAlarm?.upper95??1,
  pass:(m.byContext[c]?.stationaryFalseAlarmRate??1)<=.05&&(ci.contexts[c]?.stationaryFalseAlarm?.upper95??1)<=.05&&(m.byContext[c]?.preShiftFalseAlarmRate??1)<=.05&&(ci.contexts[c]?.preShiftFalseAlarm?.upper95??1)<=.05
 }]));
 const contextGuard=Object.values(contextGuards).every(x=>x.pass);
 const checks={
  adverseDetection:m.adverseSegmentDetectionRate>=.8&&(ci.detection?.lower95??0)>=.8,
  eachAdverseRegime:Object.values(adverseRates).every(x=>x>=.7)&&Object.values(regimeLower).every(x=>x>=.7),
  stationaryFalseAlarm:m.stationaryFalseAlarmRate<=.05&&(ci.stationaryFalseAlarm?.upper95??1)<=.05,
  preShiftFalseAlarm:m.preShiftFalseAlarmRate<=.05&&(ci.preShiftFalseAlarm?.upper95??1)<=.05,
  contextFalseAlarmGuard:contextGuard,
  delay:m.meanAdverseDetectionDelay<=25&&(ci.delay?.upper95??Infinity)<=25,
  recurrence:m.recurrenceSecondSegmentDetectionRate>=.7&&(ci.recurrence?.lower95??0)>=.7,
  beneficialDetection:m.beneficialDetectionRate>=.7&&(ci.beneficial?.lower95??0)>=.7,
  beneficialDirection:m.beneficialDirectionAccuracy>=.8&&(ci.beneficialDirection?.lower95??0)>=.8
 };
 return{...checks,adverseRates,regimeLower,contextGuards,promotionAllowed:Object.values(checks).every(Boolean)};
}
export function runG1C({outputPath=resolve('artifacts/m15-3-6g1c1d-report.json')}={}){const all=[...TRAIN,...VALID,...CONFIRM];if(new Set(all).size!==all.length||all.some(x=>x>=19501&&x<=19600))throw Error('partition leakage');const train=makeEpisodes(TRAIN),validation=makeEpisodes(VALID),confirmation=makeEpisodes(CONFIRM),protos=estimatePrototypes(train),results={};for(const model of MODELS){const selected=chooseThreshold(validation,protos,model),m=episodeMetrics(confirmation,protos,model,selected.threshold),rows=seedRows(confirmation,protos,model,selected.threshold);const keys=['detection','stationaryFalseAlarm','preShiftFalseAlarm','delay','recurrence','beneficial','beneficialDirection'];
 const ci={};
 for(const [i,k] of keys.entries()){const vals=rows.map(r=>r[k]);ci[k]={pointEstimate:vals.reduce((s,v)=>s+v,0)/vals.length,...bootstrapValues(vals,731001+i*97)};}
 ci.contexts={};for(const [ciIndex,context] of CONTEXTS.entries()){ci.contexts[context]={};for(const [j,k] of ['stationaryFalseAlarm','preShiftFalseAlarm'].entries()){const vals=rows.map(r=>r.contexts[context][k==='stationaryFalseAlarm'?'stationaryFalseAlarmRate':'preShiftFalseAlarmRate']);ci.contexts[context][k]={pointEstimate:vals.reduce((s,v)=>s+v,0)/vals.length,...bootstrapValues(vals,741001+ciIndex*31+j)};}}
 ci.regimes={};for(const [i,scenario] of ADVERSE.entries()){const vals=rows.map(r=>r.regimes[scenario]);ci.regimes[scenario]={pointEstimate:vals.reduce((s,v)=>s+v,0)/vals.length,...bootstrapValues(vals,751001+i*31)};}
 results[model]={validation:selected,confirmation:m,acceptance:acceptance(m,ci),uncertainty:{seedRows:rows,confidenceIntervals:ci}};}
const paired={};
for(let i=0;i<MODELS.length;i++){
 for(let j=i+1;j<MODELS.length;j++){
  const a=MODELS[i],b=MODELS[j];
  const ar=results[a].uncertainty.seedRows,br=results[b].uncertainty.seedRows;
  const detectionDiff=ar.map((r,k)=>r.detection-br[k].detection);
  const stationaryDiff=ar.map((r,k)=>r.stationaryFalseAlarm-br[k].stationaryFalseAlarm);
  const preShiftDiff=ar.map((r,k)=>r.preShiftFalseAlarm-br[k].preShiftFalseAlarm);
  paired[a+'-minus-'+b]={
   detectionMean:detectionDiff.reduce((s,v)=>s+v,0)/ar.length,
   stationaryFalseAlarmMean:stationaryDiff.reduce((s,v)=>s+v,0)/ar.length,
   preShiftFalseAlarmMean:preShiftDiff.reduce((s,v)=>s+v,0)/ar.length,
   confidenceIntervals:{
    detection:bootstrapValues(detectionDiff,761001+i*101+j),
    stationaryFalseAlarm:bootstrapValues(stationaryDiff,762001+i*101+j),
    preShiftFalseAlarm:bootstrapValues(preShiftDiff,763001+i*101+j)
   }
  };
 }
}
const report={schema:'m15.3.6g1c1d-v1',milestone:'M15.3.6G.1C.1D',design:{trainSeeds:TRAIN,validationSeeds:VALID,confirmationSeeds:CONFIRM,contexts:CONTEXTS,scenarios:SCENARIOS,horizon:H,models:MODELS,prototypesFitOnTrainingOnly:true,thresholdsSelectedOnValidationOnly:true,confirmationUsedForTuning:false,finalTest19501to19600Accessed:false,pairedConfirmationEpisodes:true},prototypeCount:Object.keys(protos).length,results,pairedCandidateDifferences:paired,selection:{rule:'Validation threshold must meet <=5% stationary and pre-shift episode false alarms independently in every context; otherwise minimise worst context false-alarm rate, then maximise adverse detection and minimise adverse delay. Confirmation is not used for selection.',promotableCandidates:MODELS.filter(m=>results[m].acceptance.promotionAllowed)},limitations:['Controlled synthetic categorical streams only; not real-world validity.','Adverse detection and delay exclude beneficial changes; beneficial detection and direction are reported separately.','Pre-shift false alarms count only alarms before the first adverse onset; post-onset alarms outside active recurring segments are reported separately.','Per-context false-alarm guards are evaluated independently; pooled rates cannot conceal a failing context.','Mechanism prototypes are learned from labelled synthetic training regimes; deployment would require defensible unsupervised or weakly supervised mechanism discovery.','The existing recurrence-memory candidate relaxes its threshold after its first alarm but does not yet retain a mechanism-specific memory; this remains a model limitation.','Bootstrap confidence intervals resample independent seed clusters, not dependent time steps.','No planner integration or production learning.'],plannerIntegration:false,finalTest19501to19600Accessed:false};mkdirSync(dirname(outputPath),{recursive:true});writeFileSync(outputPath,JSON.stringify(report,null,2)+'\n');return report;}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){const r=runG1C();console.log(JSON.stringify({results:Object.fromEntries(Object.entries(r.results).map(([k,v])=>[k,{threshold:v.validation.threshold,validationFeasible:v.validation.validationFeasible,confirmation:v.confirmation,acceptance:v.acceptance}])),promotable:r.selection.promotableCandidates},null,2));}
