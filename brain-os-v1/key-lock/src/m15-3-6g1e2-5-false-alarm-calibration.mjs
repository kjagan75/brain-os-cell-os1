import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// M15.3.6G.1E.2.5 — event-level alarm accounting and threshold calibration.
// Synthetic diagnostic only. Matched alternative likelihood remains an explicit oracle limitation.

export const CALIBRATION_DESIGN = Object.freeze({
  schema: 'm15.3.6g1e2-5-v1',
  contexts: ['standard-forward', 'standard-side', 'conveyor-forward', 'conveyor-side'],
  regimes: ['subtle-abrupt', 'moderate-abrupt', 'gradual', 'delayed-state', 'recurring'],
  conditions: ['clean', 'autocorrelation', 'missingness', 'sensor-noise', 'class-imbalance', 'baseline-drift', 'compound'],
  calibrationSeeds: Array.from({length: 128}, (_,i)=>90001+i),
  confirmationSeeds: Array.from({length: 64}, (_,i)=>91001+i),
  reservedFinalTestRange: [19501,19600],
  thresholds: [3,4,5,6,7,8,10],
  horizon: 180,
  onset: 70,
  delayedOnset: 94,
  cooldown: 3,
  bootstrapReplicates: 1000
});
const C=['expected','degraded','hazard'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=p=>{const z=C.reduce((s,k)=>s+p[k],0);return Object.fromEntries(C.map(k=>[k,p[k]/z]));};
const mix=(a,b,w)=>Object.fromEntries(C.map(k=>[k,a[k]*(1-w)+b[k]*w]));
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function base(ctx){return ctx.endsWith('side')?{expected:.62,degraded:.28,hazard:.10}:ctx.startsWith('conveyor')?{expected:.68,degraded:.24,hazard:.08}:{expected:.86,degraded:.12,hazard:.02};}
function alt(ctx,regime){const b=base(ctx), subtle=regime==='subtle-abrupt';return{expected:b.expected-(subtle?.06:.22),degraded:b.degraded+(subtle?.035:.12),hazard:b.hazard+(subtle?.025:.10)};}
function eventWindows(regime){return regime==='recurring'?[[70,98],[130,158]]:[[regime==='delayed-state'?94:70,180]];}
function truth(ctx,regime,t){const b=base(ctx),q=alt(ctx,regime);if(regime==='stationary'||t<70)return b;if(regime==='gradual')return mix(b,q,clamp((t-70)/55,0,1));if(regime==='delayed-state')return t<94?b:mix(b,q,clamp((t-94)/12,0,1));if(regime==='recurring')return(t>=70&&t<98)||(t>=130&&t<158)?q:b;return q;}
function draw(p,r){const u=r();let z=0;for(const k of C){z+=p[k];if(u<=z)return k;}return'hazard';}
function sample(seed,ctx,regime,condition){
 const salt=[...ctx+'|'+regime+'|'+condition].reduce((n,ch)=>(n*33+ch.charCodeAt(0))>>>0,5381),r=rng(seed^salt);
 let prev='expected',missing=0;const out=[];
 for(let t=0;t<180;t++){
  let p={...truth(ctx,regime,t)};
  if(condition==='class-imbalance'||condition==='compound')p=norm({expected:p.expected*1.15,degraded:p.degraded*1.1,hazard:p.hazard*.55});
  if(condition==='baseline-drift'||condition==='compound')p=mix(p,{expected:.76,degraded:.19,hazard:.05},clamp(t/180,0,.22));
  let v=draw(p,r);
  if(condition==='autocorrelation'||condition==='compound'){if(r()<.65)v=prev;}
  if(condition==='sensor-noise'||condition==='compound'){if(r()<.10)v=C[(C.indexOf(v)+1)%3];}
  if(condition==='missingness'||condition==='compound'){if(t%47===0)missing=3+Math.floor(r()*5);if(missing>0){v=null;missing--;}else if(r()<.15)v=null;}
  out.push(v);if(v!==null)prev=v;
 }
 return out;
}
function alarms(seq,ctx,regime,threshold){
 const b=base(ctx),q=alt(ctx,regime);let score=0,last=-99;const out=[];
 for(let t=0;t<seq.length;t++){const v=seq[t];if(v===null)continue;score=Math.max(0,score+Math.log(q[v]/b[v]));
  if(score>=threshold&&t-last>=CALIBRATION_DESIGN.cooldown){out.push(t);last=t;score=0;}
 }
 return out;
}
export function wilson(k,n,z=1.959963984540054){
 if(!Number.isInteger(k)||!Number.isInteger(n)||n<=0||k<0||k>n)throw new RangeError('invalid binomial counts');
 const p=k/n,z2=z*z,d=1+z2/n,c=(p+z2/(2*n))/d,h=z*Math.sqrt((p*(1-p)/n)+z2/(4*n*n))/d;
 return{estimate:p,lower95:Math.max(0,c-h),upper95:Math.min(1,c+h),successes:k,trials:n,method:'Wilson score interval'};
}
function scoreTrajectory(seq,ctx,regime,threshold){
 const a=alarms(seq,ctx,regime,threshold),wins=eventWindows(regime);
 const pre=a.filter(t=>t< wins[0][0]).length;
 const eventResults=wins.map(([start,end])=>{const hit=a.find(t=>t>=start&&t<end);return{start,end,detected:hit!==undefined,alarmTime:hit??null,delay:hit===undefined?null:hit-start};});
 const inEvents=a.filter(t=>wins.some(([s,e])=>t>=s&&t<e)).length;
 const post=a.length-pre-inEvents;
 return{alarms:a,preOnsetFalseAlarms:pre,postEventFalseAlarms:post,eventResults,observedFraction:seq.filter(x=>x!==null).length/seq.length};
}
function calibration(contexts,conditions,seeds){
 const byThreshold=CALIBRATION_DESIGN.thresholds.map(threshold=>{
  const rows=[];
  for(const ctx of contexts)for(const condition of conditions)for(const seed of seeds){
   const seq=sample(seed,ctx,'stationary',condition),r=scoreTrajectory(seq,ctx,'moderate-abrupt',threshold);
   rows.push({context:ctx,condition,alarm:r.alarms.length>0});
  }
  const strata=contexts.flatMap(context=>conditions.map(condition=>{
   const x=rows.filter(r=>r.context===context&&r.condition===condition),k=x.filter(r=>r.alarm).length;
   return{context,condition,...wilson(k,x.length)};
  }));
  return{threshold,strata,worstUpper95:Math.max(...strata.map(x=>x.upper95))};
 });
 const eligible=byThreshold.filter(x=>x.worstUpper95<=.05);
 return{thresholds:byThreshold,selectedThreshold:eligible.length?Math.min(...eligible.map(x=>x.threshold)):null,
  rule:'Select the lowest threshold whose Wilson upper 95% bound is <= 0.05 in every context × condition stationary stratum; otherwise select none.'};
}
function summarize(rows){
 const n=rows.length,k=rows.filter(x=>x.detected).length,delays=rows.filter(x=>x.delay!==null).map(x=>x.delay);
 return{eventRecall:wilson(k,n),meanDelay:delays.length?delays.reduce((a,b)=>a+b,0)/delays.length:null,
  delayCount:delays.length,preOnsetFalseAlarmRate:wilson(rows.filter(x=>x.preOnsetFalseAlarms>0).length,n),
  meanPreOnsetFalseAlarms:rows.reduce((s,x)=>s+x.preOnsetFalseAlarms,0)/n,
  meanPostEventFalseAlarms:rows.reduce((s,x)=>s+x.postEventFalseAlarms,0)/n,
  meanObservedFraction:rows.reduce((s,x)=>s+x.observedFraction,0)/n};
}
export function runCalibrationEvaluation(){
 const d=CALIBRATION_DESIGN, all=[...d.calibrationSeeds,...d.confirmationSeeds];
 if(all.some(s=>s>=d.reservedFinalTestRange[0]&&s<=d.reservedFinalTestRange[1]))throw new Error('reserved final-test seed contamination');
 const calibrationResult=calibration(d.contexts,d.conditions,d.calibrationSeeds);
 const confirm=[];
 for(const threshold of d.thresholds)for(const context of d.contexts)for(const regime of d.regimes)for(const condition of d.conditions){
  const events=[];
  for(const seed of d.confirmationSeeds){
   const result=scoreTrajectory(sample(seed,context,regime,condition),context,regime,threshold);
   for(const event of result.eventResults)events.push({...event,seed,preOnsetFalseAlarms:result.preOnsetFalseAlarms,postEventFalseAlarms:result.postEventFalseAlarms,observedFraction:result.observedFraction});
  }
  confirm.push({threshold,context,regime,condition,seeds:d.confirmationSeeds.length,episodes:events.length,...summarize(events),promotable:false});
 }
 const selected=calibrationResult.selectedThreshold;
 return{schema:d.schema,milestone:'M15.3.6G.1E.2.5',
  design:{contexts:d.contexts,regimes:d.regimes,conditions:d.conditions,calibrationSeeds:d.calibrationSeeds,
   confirmationSeeds:d.confirmationSeeds,reservedFinalTestSeedsAccessed:false,thresholds:d.thresholds,
   calibrationAndConfirmationDisjoint:true,matchedAlternativeLikelihood:true,cooldown:d.cooldown},
  calibration:calibrationResult,confirmation:confirm,
  summary:{confirmationStrata:confirm.length,calibrationThreshold:selected,
   calibrationFeasible:selected!==null,automaticPromotion:false,
   candidateStatus:selected===null?'no threshold met the prespecified stationary false-alarm gate':'diagnostic-only; independent scientific review required',
   metrics:'Event-level recall and delay; pre-onset false alarms are separately counted; negative delays are impossible by construction.',
   limitations:['Synthetic data only; no real-world validity.','Matched alternative likelihood retains oracle information.','Threshold calibration uses synthetic stationary calibration seeds and must not be interpreted as external validation.','Wilson intervals are marginal binomial intervals, not simultaneous family-wise intervals across all strata.','Recurring events are scored episode-by-episode; alarm cooldown is a diagnostic convention.']}
 };
}
export function writeCalibrationReport(path=resolve('artifacts/m15-3-6g1e2-5-calibration-report.json')){
 const report=runCalibrationEvaluation();mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(report,null,2)+'\n');return report;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){
 const r=writeCalibrationReport();console.log(JSON.stringify({schema:r.schema,strata:r.summary.confirmationStrata,selectedThreshold:r.summary.calibrationThreshold,feasible:r.summary.calibrationFeasible,status:r.summary.candidateStatus},null,2));
}
