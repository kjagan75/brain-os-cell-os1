import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// M15.3.6G.1E.2.5.1: diagnostic root-cause attribution and non-oracle evidence models.
// Synthetic only. Thresholds are calibrated on stationary trajectories and tested on disjoint seeds.

export const DESIGN=Object.freeze({
 schema:'m15.3.6g1e2-5-1-v1',
 contexts:['standard-forward','standard-side','conveyor-forward','conveyor-side'],
 regimes:['subtle-abrupt','moderate-abrupt','gradual','delayed-state','recurring'],
 conditions:['clean','autocorrelation','missingness','sensor-noise','class-imbalance','baseline-drift','compound'],
 methods:['nominal-marginal','adaptive-local-contrast','autocorrelation-adjusted-contrast','transition-contrast'],
 calibrationSeeds:Array.from({length:128},(_,i)=>92001+i),
 confirmationSeeds:Array.from({length:64},(_,i)=>93001+i),
 reservedFinalTestRange:[19501,19600],
 horizon:180,onset:70,delayedOnset:94,window:12,referenceWindow:24,calibrationQuantile:.95
});
const C=['expected','degraded','hazard'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=p=>{const s=p.reduce((a,v)=>a+v,0);if(!Number.isFinite(s)||s<=0)throw new Error('invalid categorical probability vector');return p.map(v=>v/s);};
const mix=(a,b,w)=>a.map((v,i)=>v*(1-w)+b[i]*w);
const base=ctx=>ctx.endsWith('side')?[.62,.28,.10]:ctx.startsWith('conveyor')?[.68,.24,.08]:[.86,.12,.02];
function alternative(ctx,regime){const b=base(ctx),d=regime==='subtle-abrupt'?[.06,.035,.025]:[.22,.12,.10];return norm(b.map((v,i)=>v+[-d[0],d[1],d[2]][i]));}
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function draw(p,r){const u=r();let z=0;for(let i=0;i<3;i++){z+=p[i];if(u<=z)return C[i];}return'hazard';}
function truth(ctx,regime,t){const b=base(ctx),q=alternative(ctx,regime);if(regime==='stationary'||t<70)return b;if(regime==='gradual')return mix(b,q,clamp((t-70)/55,0,1));if(regime==='delayed-state')return t<94?b:mix(b,q,clamp((t-94)/12,0,1));if(regime==='recurring')return(t>=70&&t<98)||(t>=130&&t<158)?q:b;return q;}
function sample(seed,ctx,regime,condition){
 const salt=[...ctx+'|'+regime+'|'+condition].reduce((n,c)=>(n*33+c.charCodeAt(0))>>>0,5381),r=rng(seed^salt);
 let prev='expected',missing=0;const out=[];
 for(let t=0;t<DESIGN.horizon;t++){
  let p=truth(ctx,regime,t);
  if(condition==='class-imbalance'||condition==='compound')p=norm(p.map((v,i)=>v*[1.15,1.10,.55][i]));
  if(condition==='baseline-drift'||condition==='compound')p=mix(p,[.76,.19,.05],clamp(t/180,0,.22));
  let v=draw(p,r);
  if(condition==='autocorrelation'||condition==='compound'){if(r()<.65)v=prev;}
  if(condition==='sensor-noise'||condition==='compound'){if(r()<.10)v=C[(C.indexOf(v)+1)%3];}
  if(condition==='missingness'||condition==='compound'){if(t%47===0)missing=3+Math.floor(r()*5);if(missing>0){v=null;missing--;}else if(r()<.15)v=null;}
  out.push(v);if(v!==null)prev=v;
 }
 return out;
}
export function sampleTrajectory(seed,context,regime,condition){return sample(seed,context,regime,condition);}\nconst counts=xs=>{const a=[0,0,0];for(const x of xs)if(x!==null)a[C.indexOf(x)]++;return a;};
const dist=xs=>{const a=counts(xs),n=a.reduce((s,v)=>s+v,0);return a.map(v=>n?v/n:1/3);};
const js=(p,q)=>{const m=p.map((v,i)=>(v+q[i])/2);const kl=(a,b)=>a.reduce((s,v)=>s+(v>0?v*Math.log(v/b[C.indexOf(v)]||1):0),0); // replaced below with indexed form
 let out=0;for(let i=0;i<p.length;i++){if(p[i]>0)out+=.5*p[i]*Math.log(p[i]/m[i]);if(q[i]>0)out+=.5*q[i]*Math.log(q[i]/m[i]);}return out/Math.log(2);
};
function lagOneRho(xs){const v=xs.filter(x=>x!==null);if(v.length<3)return 0;let same=0;for(let i=1;i<v.length;i++)if(v[i]===v[i-1])same++;const observed=same/(v.length-1);const p=dist(v),chance=p.reduce((s,x)=>s+x*x,0);return clamp((observed-chance)/Math.max(.02,1-chance),0,.95);}
function transitionDist(xs){const a=Array(9).fill(0);for(let i=1;i<xs.length;i++)if(xs[i-1]!==null&&xs[i]!==null)a[C.indexOf(xs[i-1])*3+C.indexOf(xs[i])]++;const n=a.reduce((s,v)=>s+v,0);return a.map(v=>(v+.5)/(n+4.5));}
function js9(p,q){let s=0;for(let i=0;i<p.length;i++){const m=(p[i]+q[i])/2;s+=.5*p[i]*Math.log(p[i]/m)+.5*q[i]*Math.log(q[i]/m);}return s/Math.log(2);}
function scoreAt(seq,t,method,ctx){
 const w=DESIGN.window,ref=DESIGN.referenceWindow;
 if(t<ref+w)return 0;
 const recent=seq.slice(t-w+1,t+1),prior=seq.slice(t-w-ref+1,t-w+1);
 if(method==='nominal-marginal')return js(dist(recent),base(ctx));
 if(method==='adaptive-local-contrast')return js(dist(recent),dist(prior));
 if(method==='autocorrelation-adjusted-contrast'){
  const rho=lagOneRho(recent),effective=clamp((1-rho)/(1+rho),.05,1);
  return js(dist(recent),dist(prior))*Math.sqrt(effective);
 }
 if(method==='transition-contrast')return js9(transitionDist(recent),transitionDist(prior));
 throw new Error('unknown method '+method);
}
function trajectoryScores(seq,method,ctx){const out=[];for(let t=0;t<seq.length;t++)out.push(scoreAt(seq,t,method,ctx));return out;}
const quantile=(a,q)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.ceil(q*s.length)-1)];};
function alarm(scores,threshold){const i=scores.findIndex(x=>x>=threshold);return i<0?null:i;}
function windows(regime){return regime==='recurring'?[[70,98],[130,158]]:[[regime==='delayed-state'?94:70,180]];}
function wilson(k,n){const z=1.959963984540054,p=k/n,z2=z*z,d=1+z2/n,c=(p+z2/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z2/(4*n*n))/d;return{estimate:p,lower95:Math.max(0,c-h),upper95:Math.min(1,c+h),successes:k,trials:n};}
function calibration(){
 const rows=[];
 for(const method of DESIGN.methods)for(const context of DESIGN.contexts)for(const condition of DESIGN.conditions){
  const maxima=DESIGN.calibrationSeeds.map(seed=>Math.max(...trajectoryScores(sample(seed,context,'stationary',condition),method,context)));
  rows.push({method,context,condition,threshold:quantile(maxima,DESIGN.calibrationQuantile),calibrationFalseAlarmCount:maxima.filter(x=>x>quantile(maxima,DESIGN.calibrationQuantile)).length,
   maxScoreQuantile:quantile(maxima,DESIGN.calibrationQuantile)});
 }
 return rows;
}
function attribution(){
 const rows=[];
 for(const context of DESIGN.contexts)for(const condition of DESIGN.conditions){
  const nominal=base(context);
  const observed=DESIGN.calibrationSeeds.map(seed=>dist(sample(seed,context,'stationary',condition).slice(0,48)));
  const mean=nominal.map((_,i)=>observed.reduce((s,p)=>s+p[i],0)/observed.length);
  const rho=DESIGN.calibrationSeeds.map(seed=>lagOneRho(sample(seed,context,'stationary',condition).slice(0,48))).reduce((a,b)=>a+b,0)/DESIGN.calibrationSeeds.length;
  rows.push({context,condition,nominalBaseline:nominal,observedEarlyMean:mean,baselineTotalVariation:.5*nominal.reduce((s,v,i)=>s+Math.abs(v-mean[i]),0),meanLagOneRho:rho});
 }
 return rows;
}
function evaluate(cal){
 const out=[];
 for(const c of cal){
  const rows=[];
  for(const seed of DESIGN.confirmationSeeds){
   const seq=sample(seed,c.context,'stationary',c.condition),a=alarm(trajectoryScores(seq,c.method,c.context),c.threshold);
   rows.push({seed,alarm:a!==null,alarmTime:a});
  }
  const k=rows.filter(x=>x.alarm).length;
  out.push({...c,confirmationFalseAlarm:wilson(k,rows.length),confirmationSeeds:rows.length});
 }
 const eventRows=[];
 for(const c of cal)for(const regime of DESIGN.regimes){
  const episodes=[];
  for(const seed of DESIGN.confirmationSeeds){
   const seq=sample(seed,c.context,regime,c.condition),a=alarm(trajectoryScores(seq,c.method,c.context),c.threshold);
   for(const [start,end] of windows(regime)){const hit=a!==null&&a>=start&&a<end;episodes.push({seed,start,end,detected:hit,delay:hit?a-start:null,alarmTime:a});}
  }
  const k=episodes.filter(x=>x.detected).length,delays=episodes.filter(x=>x.delay!==null).map(x=>x.delay);
  eventRows.push({method:c.method,context:c.context,regime,condition:c.condition,threshold:c.threshold,episodes:episodes.length,
   eventRecall:wilson(k,episodes.length),meanDelay:delays.length?delays.reduce((s,x)=>s+x,0)/delays.length:null,
   delayCount:delays.length,preOnsetFalseAlarmRate:wilson(episodes.filter(x=>x.alarmTime!==null&&x.alarmTime<episodes[0].start).length,episodes.length)});
 }
 return{stationary:out,events:eventRows};
}
export function runRootCauseExperiment(){
 const all=[...DESIGN.calibrationSeeds,...DESIGN.confirmationSeeds];
 if(all.some(s=>s>=19501&&s<=19600))throw new Error('reserved final-test seeds accessed');
 const cal=calibration(),results=evaluate(cal),attr=attribution();
 const methods=DESIGN.methods.map(method=>{
  const st=results.stationary.filter(x=>x.method===method),ev=results.events.filter(x=>x.method===method);
  return{method,meanConfirmationFalseAlarm:st.reduce((s,x)=>s+x.confirmationFalseAlarm.estimate,0)/st.length,
   worstFalseAlarmUpper95:Math.max(...st.map(x=>x.confirmationFalseAlarm.upper95)),
   meanEventRecall:ev.reduce((s,x)=>s+x.eventRecall.estimate,0)/ev.length,
   eventStrata:ev.length,stationaryStrata:st.length};
 });
 return{schema:DESIGN.schema,milestone:'M15.3.6G.1E.2.5.1',
  design:{...DESIGN,calibrationAndConfirmationDisjoint:true,reservedFinalTestSeedsAccessed:false,oracleAlternativeUsed:false,
   thresholds:'Per-method, per-context and per-condition 95th percentile of stationary calibration maximum score.'},
  rootCauseAttribution:attr,calibration:cal,stationaryConfirmation:results.stationary,eventConfirmation:results.events,methodSummary:methods,
  conclusions:{interpretation:'Diagnostic comparison only. Calibration thresholds are condition-specific synthetic thresholds; they do not establish deployment calibration.',
   noPromotion:true,limitations:['Synthetic generator only.','Condition labels are known to the experiment; real deployments may not know the nuisance regime.','Marginal Wilson intervals are not simultaneous across strata.','A first-alarm-only score can miss recurring later episodes after an early false alarm.','Adaptive local contrast may suppress gradual changes; inspect per-regime strata.']}}
}
export function writeRootCauseReport(path=resolve('artifacts/m15-3-6g1e2-5-1-root-cause-report.json')){
 const report=runRootCauseExperiment();mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(report,null,2)+'\n');return report;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){const r=writeRootCauseReport();console.log(JSON.stringify({schema:r.schema,methods:r.methodSummary},null,2));}
