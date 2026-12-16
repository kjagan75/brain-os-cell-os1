import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const DESIGN=Object.freeze({
 schema:'m15.3.6g1e2-5-2-v1',
 contexts:['standard-forward','standard-side','conveyor-forward','conveyor-side'],
 regimes:['subtle-abrupt','moderate-abrupt','gradual','delayed-state','recurring'],
 methods:['fixed-nominal-control','adaptive-dirichlet','dual-timescale-adaptive','dependence-aware-innovation','prequential-cusum'],
 calibrationSeeds:Array.from({length:128},(_,i)=>94001+i),
 confirmationSeeds:Array.from({length:64},(_,i)=>95001+i),
 blindSeeds:Array.from({length:64},(_,i)=>96001+i),
 reservedFinalTestRange:[19501,19600],horizon:180,onset:70,delayedOnset:94,
 bootstrapReplicates:2000,bootstrapSeed:97123
});
const C=['expected','degraded','hazard'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const norm=a=>{const s=a.reduce((x,y)=>x+y,0);if(!(s>0))throw Error('invalid probabilities');return a.map(x=>x/s);};
const base=ctx=>ctx.endsWith('side')?[.62,.28,.10]:ctx.startsWith('conveyor')?[.68,.24,.08]:[.86,.12,.02];
const alt=(ctx,reg)=>{const b=base(ctx),d=reg==='subtle-abrupt'?[.06,.035,.025]:[.22,.12,.10];return norm(b.map((v,i)=>v+[-d[0],d[1],d[2]][i]));};
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function draw(p,r){const u=r();let a=0;for(let i=0;i<3;i++){a+=p[i];if(u<=a)return C[i];}return'hazard';}
function truth(ctx,reg,t){const b=base(ctx),q=alt(ctx,reg);if(reg==='stationary'||t<70)return b;if(reg==='gradual')return norm(b.map((v,i)=>v*(1-clamp((t-70)/55,0,1))+q[i]*clamp((t-70)/55,0,1)));if(reg==='delayed-state')return t<94?b: norm(b.map((v,i)=>v*(1-clamp((t-94)/12,0,1))+q[i]*clamp((t-94)/12,0,1)));if(reg==='recurring')return(t>=70&&t<98)||(t>=130&&t<158)?q:b;return q;}
const NUISANCE={
 clean:{rho:0,miss:0,flip:0,weights:[1,1,1],drift:0},
 autocorrelation:{rho:.55,miss:0,flip:0,weights:[1,1,1],drift:0},
 missingness:{rho:0,miss:.18,flip:0,weights:[1,1,1],drift:0},
 sensorNoise:{rho:0,miss:0,flip:.12,weights:[1,1,1],drift:0},
 classShift:{rho:0,miss:0,flip:0,weights:[1.35,1.15,.55],drift:0},
 drift:{rho:0,miss:0,flip:0,weights:[1,1,1],drift:.20},
 compoundBlind:{rho:.72,miss:.24,flip:.18,weights:[1.5,1.1,.45],drift:.30},
 compoundBlind2:{rho:.38,miss:.31,flip:.24,weights:[1.2,.72,.62],drift:.40},
};
function sample(seed,ctx,regime,nuisance){
 const r=rng(seed^([...ctx+'|'+regime+'|'+nuisance].reduce((a,c)=>(a*33+c.charCodeAt(0))>>>0,5381)));
 const n=NUISANCE[nuisance];let prev='expected',burst=0;const out=[];
 for(let t=0;t<DESIGN.horizon;t++){
  let p=truth(ctx,regime,t);p=norm(p.map((v,i)=>v*n.weights[i]));
  if(n.drift)p=norm(p.map((v,i)=>v*(1-clamp(t/180,0,n.drift))+[.76,.19,.05][i]*clamp(t/180,0,n.drift)));
  let x=draw(p,r);if(r()<n.rho)x=prev;if(r()<n.flip)x=C[(C.indexOf(x)+1)%3];
  if(r()<n.miss)burst=2+Math.floor(r()*4);if(burst>0){x=null;burst--;}
  out.push(x);if(x!==null)prev=x;
 }
 return out;
}
function makeState(method,ctx){
 const b=base(ctx);
 return{method,counts:[...b.map(x=>x*12)],fast:[...b],slow:[...b],prev:null,same:0,pairs:0,score:0,evidence:0,surpriseMean:0,surpriseVar:1};
}
function observe(state,x){
 if(x===null){state.prev=null;return 0;}
 const i=C.indexOf(x),p=state.counts.map(v=>v/(state.counts.reduce((a,b)=>a+b,0)));
 const surprise=-Math.log(Math.max(.005,p[i]));
 let score=surprise/4;
 if(state.method==='fixed-nominal-control')score=-Math.log(Math.max(.005,baseForState(state)[i]))/4;
 if(state.method==='adaptive-dirichlet'){
  score=surprise/4;
  for(let j=0;j<3;j++)state.counts[j]=.985*state.counts[j]+(j===i?1:0);
  state.counts[i]+=0.015;
 }
 if(state.method==='dual-timescale-adaptive'){
  const f=-Math.log(Math.max(.005,state.fast[i])),s=-Math.log(Math.max(.005,state.slow[i]));
  score=Math.abs(f-s)/3;
  for(let j=0;j<3;j++){state.fast[j]=.97*state.fast[j]+(j===i?.03:0);state.slow[j]=.997*state.slow[j]+(j===i?.003:0);}
 }
 if(state.method==='dependence-aware-innovation'){
  score=surprise/4;
  const rho=state.pairs?clamp((state.same/state.pairs-.45)/.55,0,.9):0;
  score*=Math.sqrt((1-rho)/(1+rho));
  if(state.prev!==null){state.pairs++;if(state.prev===x)state.same++;}
  for(let j=0;j<3;j++)state.counts[j]=.99*state.counts[j]+(j===i?1:0);
 }
 if(state.method==='prequential-cusum'){
  const z=(surprise-state.surpriseMean)/Math.sqrt(Math.max(.05,state.surpriseVar));
  state.evidence=Math.max(0,state.evidence+z-.35);
  score=state.evidence;
  const delta=surprise-state.surpriseMean;
  state.surpriseMean+=.01*delta;
  state.surpriseVar=.99*state.surpriseVar+.01*delta*delta;
  for(let j=0;j<3;j++)state.counts[j]=.997*state.counts[j]+(j===i?1:0);
 }
 state.prev=x;return score;
}
function baseForState(s){return s.contextBase;}
export function scoreObservationStream(seq,method,ctx){
 const s=makeState(method,ctx);s.contextBase=base(ctx);
 return seq.map(x=>observe(s,x));
}
export function maxValue(values){
 let result=-Infinity;
 for(const value of values){
  if(Number.isNaN(value))return NaN;
  if(value>result)result=value;
 }
 return result;
}
const max=maxValue;
const quantile=(a,q)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.ceil(q*s.length)-1)];};
const alarm=(scores,threshold)=>{const i=scores.findIndex(x=>x>=threshold);return i<0?null:i;};
function findAlarms(scores,threshold,cooldown=3){const out=[];for(let i=0;i<scores.length;i++){if(scores[i]>=threshold){out.push(i);i+=cooldown;}}return out;}
function bootstrap(values,seed=DESIGN.bootstrapSeed){
 const r=rng(seed),n=values.length,means=[];
 for(let b=0;b<DESIGN.bootstrapReplicates;b++){let s=0;for(let i=0;i<n;i++)s+=values[Math.floor(r()*n)];means.push(s/n);}
 return{estimate:values.reduce((a,b)=>a+b,0)/n,lower95:quantile(means,.025),upper95:quantile(means,.975),clusters:n,replicates:DESIGN.bootstrapReplicates};
}
export function exactOneSidedUpper95(successes,trials,alpha=.05){
 if(!Number.isInteger(successes)||!Number.isInteger(trials)||trials<=0||successes<0||successes>trials)return NaN;
 if(successes===trials)return 1;
 const cdf=p=>{let term=Math.pow(1-p,trials),sum=term;for(let k=0;k<successes;k++){term*=((trials-k)/(k+1))*(p/(1-p));sum+=term;}return sum;};
 let lo=0,hi=1;for(let i=0;i<80;i++){const mid=(lo+hi)/2;if(cdf(mid)>alpha)lo=mid;else hi=mid;}return hi;
}
function preOnsetSummary(values){
 const events=values.reduce((a,b)=>a+b,0),trials=values.length;
 return{estimate:events/trials,upper95:exactOneSidedUpper95(events,trials),events,trials,clusters:trials,method:'one-sided-exact-Clopper-Pearson',confidence:.95};
}
function episodes(reg){return reg==='recurring'?[[70,98],[130,158]]:[[reg==='delayed-state'?94:70,180]];}
export function restrictedEpisodeDelays(alarms,episodeList,horizon=DESIGN.horizon){return episodeList.map(([start,end])=>{const alarmIndex=alarms.find(x=>x>=start&&x<end);return alarmIndex===undefined?horizon:alarmIndex-start;});}
function detectorAudit(){return{allowed:['observationStream','context','internalPastState'],forbidden:['regime','nuisanceCondition','eventOnset','eventType','generatorParameters','futureObservations'],labelsPassedToDetector:false,prequential:true};}

const RECALL_FLOORS=Object.freeze({'subtle-abrupt':.20,'moderate-abrupt':.35,gradual:.25,'delayed-state':.20,recurring:.20});
export function evaluateAcceptanceGates(report){
 const methods=report.design.methods,results=[];
 for(const method of methods){
  const failures=[],own=a=>a.filter(x=>x.method===method);
  const st=own(report.stationaryConfirmation),ev=own(report.eventConfirmation),bs=own(report.blindStationaryConfirmation||[]),be=own(report.blindChallenge);
  if(st.length!==4*6)failures.push('missing stationary context/nuisance strata');
  if(ev.length!==4*6*5)failures.push('missing confirmation event context/nuisance/regime strata');
  if(bs.length!==4*4)failures.push('missing blind stationary false-alarm strata');
  if(be.length!==4*4*5)failures.push('missing blind event context/nuisance/regime strata');
  for(const x of st)if(!Number.isFinite(x.clusterBootstrap?.upper95)||x.clusterBootstrap.upper95>.05)failures.push(`stationary false-alarm upper bound > 0.05: ${x.context}/${x.nuisance}`);
  for(const x of ev){
   if(!Number.isFinite(x.recall?.lower95)||x.recall.lower95<RECALL_FLOORS[x.regime])failures.push(`confirmation recall floor failed: ${x.context}/${x.nuisance}/${x.regime}`);
   if(!Number.isFinite(x.delay?.upper95)||x.delay.upper95>60)failures.push(`confirmation restricted mean delay > 60: ${x.context}/${x.nuisance}/${x.regime}`);
   if(!Number.isFinite(x.preOnsetFalseAlarm?.upper95)||x.preOnsetFalseAlarm.upper95>.05||x.preOnsetFalseAlarm.method!=='one-sided-exact-Clopper-Pearson'||x.preOnsetFalseAlarm.clusters!==64)failures.push(`confirmation pre-onset false-alarm upper bound > 0.05 or invalid: ${x.context}/${x.nuisance}/${x.regime}`);
  }
  for(const x of bs)if(!Number.isFinite(x.falseAlarm?.upper95)||x.falseAlarm.upper95>.05)failures.push(`blind stationary false-alarm upper bound > 0.05: ${x.context}/${x.blindNuisance}`);
  for(const x of be){
   if(!Number.isFinite(x.recall?.lower95)||x.recall.lower95<RECALL_FLOORS[x.regime])failures.push(`blind recall floor failed: ${x.context}/${x.blindNuisance}/${x.regime}`);
   if(!Number.isFinite(x.restrictedMeanDelay?.upper95)||x.restrictedMeanDelay.upper95>60)failures.push(`blind restricted mean delay > 60: ${x.context}/${x.blindNuisance}/${x.regime}`);
   if(!Number.isFinite(x.preOnsetFalseAlarm?.upper95)||x.preOnsetFalseAlarm.upper95>.05||x.preOnsetFalseAlarm.method!=='one-sided-exact-Clopper-Pearson'||x.preOnsetFalseAlarm.clusters!==64)failures.push(`blind pre-onset false-alarm upper bound > 0.05 or invalid: ${x.context}/${x.blindNuisance}/${x.regime}`);
  }
  const intervals=[...st.map(x=>x.clusterBootstrap),...ev.flatMap(x=>[x.recall,x.delay]),...bs.map(x=>x.falseAlarm),...be.flatMap(x=>[x.recall,x.restrictedMeanDelay])];
  if(intervals.some(x=>x?.clusters!==64||x?.replicates!==2000))failures.push('cluster bootstrap contract violated');
  if(report.detectorInputAudit?.labelsPassedToDetector!==false||report.detectorInputAudit?.prequential!==true)failures.push('detector information-boundary audit failed');
  if(report.design?.reservedFinalTestSeedsAccessed!==false)failures.push('reserved final-test seed invariant failed');
  results.push({method,eligible:failures.length===0,failures});
 }
 return{policy:'all-context-all-stratum; no pooled-average substitution; percentile seed-cluster bootstrap for fractional endpoints; one-sided exact Clopper-Pearson for binary pre-onset endpoint',recallFloors:RECALL_FLOORS,stationaryFalseAlarmUpper95Max:.05,preOnsetFalseAlarmUpper95Max:.05,restrictedMeanDelayUpper95Max:60,results,anyEligible:results.some(x=>x.eligible),promotionAuthorized:false};
}
function run(){
 const all=[...DESIGN.calibrationSeeds,...DESIGN.confirmationSeeds,...DESIGN.blindSeeds];
 if(all.some(s=>s>=19501&&s<=19600)||new Set(all).size!==all.length)throw Error('seed overlap or reserved seed access');
 if(DESIGN.calibrationSeeds.length!==128||DESIGN.confirmationSeeds.length!==64||DESIGN.blindSeeds.length!==64)throw Error('frozen seed partition size mismatch');
 const methods=DESIGN.methods,calibration=[],stationary=[],stationaryPooled=[],events=[],blind=[],blindStationary=[];
 for(const ctx of DESIGN.contexts)for(const method of methods){
  const maxima=[];
  for(const seed of DESIGN.calibrationSeeds){
   let seedMaximum=0;
   for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift']){
    seedMaximum=Math.max(seedMaximum,max(scoreObservationStream(sample(seed,ctx,'stationary',nuisance),method,ctx)));
   }
   maxima.push(seedMaximum);
  }
  const threshold=quantile(maxima,.95);calibration.push({context:ctx,method,threshold,pooledSeedClusters:maxima.length,nuisanceFamiliesPooled:6,conditionLabelsUsedForThreshold:false});
  const pooledBySeed=DESIGN.confirmationSeeds.map(()=>0);
  for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift']){
   const outcomes=DESIGN.confirmationSeeds.map(seed=>alarm(scoreObservationStream(sample(seed,ctx,'stationary',nuisance),method,ctx),threshold)!==null?1:0);
   outcomes.forEach((v,i)=>pooledBySeed[i]+=v/6);
   stationary.push({context:ctx,method,nuisance,clusterBootstrap:bootstrap(outcomes)});
   for(const regime of DESIGN.regimes){
    const perSeed=DESIGN.confirmationSeeds.map(seed=>{
     const alarms=findAlarms(scoreObservationStream(sample(seed,ctx,regime,nuisance),method,ctx),threshold);
     const eps=episodes(regime);const hits=eps.map(([start,end])=>alarms.some(a=>a>=start&&a<end)?1:0);
     const delays=restrictedEpisodeDelays(alarms,eps);
     return{recall:hits.reduce((x,y)=>x+y,0)/hits.length,delay:delays.length?delays.reduce((x,y)=>x+y,0)/delays.length:null,preAlarm:alarms.some(a=>a<eps[0][0])?1:0,postAlarm:alarms.some(a=>a>=eps[eps.length-1][1])?1:0};
    });
    events.push({context:ctx,method,nuisance,regime,recall:bootstrap(perSeed.map(x=>x.recall)),delay:bootstrap(perSeed.map(x=>x.delay??DESIGN.horizon)),preOnsetFalseAlarm:preOnsetSummary(perSeed.map(x=>x.preAlarm)),postEventFalseAlarm:bootstrap(perSeed.map(x=>x.postAlarm))});
   }
  }
  stationaryPooled.push({context:ctx,method,pooledAcrossNuisanceFamilies:true,clusterBootstrap:bootstrap(pooledBySeed)});
  for(const nuisance of ['compoundBlind','compoundBlind2','autocorrelation','drift']){
   const stationaryFalseAlarms=DESIGN.blindSeeds.map(seed=>alarm(scoreObservationStream(sample(seed,ctx,'stationary',nuisance),method,ctx),threshold)!==null?1:0);
   blindStationary.push({context:ctx,method,blindNuisance:nuisance,falseAlarm:bootstrap(stationaryFalseAlarms)});
   for(const regime of DESIGN.regimes){
    const perSeed=DESIGN.blindSeeds.map(seed=>{
     const alarms=findAlarms(scoreObservationStream(sample(seed,ctx,regime,nuisance),method,ctx),threshold),eps=episodes(regime);
     const hits=eps.map(([st,en])=>alarms.some(a=>a>=st&&a<en)?1:0);
     const delays=restrictedEpisodeDelays(alarms,eps);
     return{recall:hits.reduce((x,y)=>x+y,0)/hits.length,delay:delays.length?delays.reduce((x,y)=>x+y,0)/delays.length:null,preAlarm:alarms.some(a=>a<eps[0][0])?1:0,postAlarm:alarms.some(a=>a>=eps[eps.length-1][1])?1:0};
    });
    blind.push({context:ctx,method,blindNuisance:nuisance,regime,recall:bootstrap(perSeed.map(x=>x.recall)),restrictedMeanDelay:bootstrap(perSeed.map(x=>x.delay??DESIGN.horizon)),preOnsetFalseAlarm:preOnsetSummary(perSeed.map(x=>x.preAlarm)),postEventFalseAlarm:bootstrap(perSeed.map(x=>x.postAlarm))});
   }
  }
 }
 const summaries=methods.map(method=>({method,pooledStationary:stationaryPooled.filter(x=>x.method===method),stationary:stationary.filter(x=>x.method===method),events:events.filter(x=>x.method===method),blindStationary:blindStationary.filter(x=>x.method===method),blind:blind.filter(x=>x.method===method)}));
 const report={schema:DESIGN.schema,milestone:'M15.3.6G.1E.2.5.2',design:{...DESIGN,calibrationAndConfirmationDisjoint:true,blindAndOtherPartitionsDisjoint:true,reservedFinalTestSeedsAccessed:false,thresholds:'One pooled stationary maximum-score 95th percentile per context and method; nuisance labels not passed to detector or threshold routine.',intervalUnit:'seed trajectory cluster',intervals:'percentile 95% cluster bootstrap; marginal, not simultaneous'},detectorInputAudit:detectorAudit(),calibration,stationaryConfirmation:stationary,pooledStationaryConfirmation:stationaryPooled,eventConfirmation:events,blindChallenge:blind,blindStationaryConfirmation:blindStationary,methodSummary:summaries,conclusions:{syntheticDiagnosticOnly:true,noPromotion:true,plannerRuntimeIntegration:false,realWorldClaim:false,scientificAcceptance:'pending-independent-review'}};report.acceptanceGates=evaluateAcceptanceGates(report);return report;
}
export function runNuisanceAdaptiveExperiment(){return run();}
export function writeNuisanceAdaptiveReport(path=resolve('artifacts/m15-3-6g1e2-5-2-nuisance-adaptive-report.json')){const r=run();mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(r,null,2)+'\n');return r;}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){const r=writeNuisanceAdaptiveReport();console.log(JSON.stringify({schema:r.schema,calibration:r.calibration.length,stationary:r.stationaryConfirmation.length,events:r.eventConfirmation.length,blind:r.blindChallenge.length},null,2));}


// ABL-01: comparator-only diagnostic. It reuses the frozen calibration and
// confirmation seeds and the unchanged fixed-nominal score stream.
const abl01Mean=values=>values.reduce((sum,value)=>sum+value,0)/values.length;
function firstAlarmWithComparator(scores,threshold,comparator){
 const i=scores.findIndex(x=>comparator==='gte'?x>=threshold:x>threshold);
 return i<0?null:i;
}
function findAlarmsWithComparator(scores,threshold,comparator,cooldown=3){
 const out=[];
 for(let i=0;i<scores.length;i++){
  const hit=comparator==='gte'?scores[i]>=threshold:scores[i]>threshold;
  if(hit){out.push(i);i+=cooldown;}
 }
 return out;
}
export function runFixedThresholdTieAblation(frozenReport){
 if(frozenReport?.schema!==DESIGN.schema)throw Error('ABL-01 requires the frozen 2.5.2F report');
 if(frozenReport.design?.reservedFinalTestSeedsAccessed!==false)throw Error('reserved final-test seed invariant');
 if(frozenReport.design?.calibrationSeeds?.join(',')!==DESIGN.calibrationSeeds.join(','))throw Error('calibration seed partition mismatch');
 if(frozenReport.design?.confirmationSeeds?.join(',')!==DESIGN.confirmationSeeds.join(','))throw Error('confirmation seed partition mismatch');
 const calibration=[],stationary=[],events=[],support=[];
 for(const ctx of DESIGN.contexts){
  const baseP=base(ctx),scoreSupport=[0,...baseP.map(p=>-Math.log(Math.max(.005,p))/4)].sort((a,b)=>a-b);
  const uniqueSupport=[...new Set(scoreSupport)];
  const maxSupport=Math.max(...uniqueSupport);
  for(const category of C){
   const index=C.indexOf(category),score=-Math.log(Math.max(.005,baseP[index]))/4;
   support.push({context:ctx,category,probability:baseP[index],score});
  }
  for(const method of ['fixed-nominal-control']){
   const maxima=[];
   for(const seed of DESIGN.calibrationSeeds){
    let seedMaximum=0;
    for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift']){
     seedMaximum=Math.max(seedMaximum,max(scoreObservationStream(sample(seed,ctx,'stationary',nuisance),method,ctx)));
    }
    maxima.push(seedMaximum);
   }
   const threshold=quantile(maxima,.95);
   const frozen=frozenReport.calibration.find(x=>x.context===ctx&&x.method===method);
   if(!frozen||Math.abs(frozen.threshold-threshold)>1e-12)throw Error('ABL-01 threshold does not match frozen calibration for '+ctx);
   const equalitySupport=uniqueSupport.filter(x=>Math.abs(x-threshold)<=1e-12);
   const greaterSupport=uniqueSupport.filter(x=>x>threshold);
   calibration.push({context:ctx,method,threshold,frozenThreshold:frozen.threshold,calibrationSeedClusters:maxima.length,scoreSupport:uniqueSupport,maximumPossibleScore:maxSupport,thresholdEqualsMaximumSupport:Math.abs(threshold-maxSupport)<=1e-12,equalitySupportCount:equalitySupport.length,strictlyAboveThresholdSupportCount:greaterSupport.length,thresholdRule:'unchanged pooled stationary maximum-score 95th percentile'});
   for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift']){
    const perSeed=DESIGN.confirmationSeeds.map(seed=>{
     const scores=scoreObservationStream(sample(seed,ctx,'stationary',nuisance),method,ctx);
     const ge=firstAlarmWithComparator(scores,threshold,'gte'),gt=firstAlarmWithComparator(scores,threshold,'gt');
     return{ge:ge===null?0:1,gt:gt===null?0:1,equalityOnly:ge!==null&&gt===null?1:0,maxEquals:scores.some(x=>Math.abs(x-threshold)<=1e-12)?1:0};
    });
    const ge=perSeed.map(x=>x.ge),gt=perSeed.map(x=>x.gt),diff=perSeed.map(x=>x.ge-x.gt);
    stationary.push({context:ctx,method,nuisance,trajectories:perSeed.length,greaterOrEqual:{falseAlarm:bootstrap(ge)},strictGreater:{falseAlarm:bootstrap(gt)},pairedDifference:{estimate:abl01Mean(diff),interval:bootstrap(diff)},equalityOnlyTrajectoryCount:perSeed.reduce((s,x)=>s+x.equalityOnly,0),trajectoriesWithThresholdScore:perSeed.reduce((s,x)=>s+x.maxEquals,0)});
   }
   for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift'])for(const regime of DESIGN.regimes){
    const eps=episodes(regime);
    const perSeed=DESIGN.confirmationSeeds.map(seed=>{
     const scores=scoreObservationStream(sample(seed,ctx,regime,nuisance),method,ctx);
     const ge=findAlarmsWithComparator(scores,threshold,'gte'),gt=findAlarmsWithComparator(scores,threshold,'gt');
     const metric=alarms=>{const hits=eps.map(([start,end])=>alarms.some(a=>a>=start&&a<end)?1:0);const delays=restrictedEpisodeDelays(alarms,eps);return{recall:hits.reduce((a,b)=>a+b,0)/hits.length,delay:delays.reduce((a,b)=>a+b,0)/delays.length,pre:alarms.some(a=>a<eps[0][0])?1:0};};
     return{ge:metric(ge),gt:metric(gt)};
    });
    const geRecall=perSeed.map(x=>x.ge.recall),gtRecall=perSeed.map(x=>x.gt.recall),geDelay=perSeed.map(x=>x.ge.delay),gtDelay=perSeed.map(x=>x.gt.delay),gePre=perSeed.map(x=>x.ge.pre),gtPre=perSeed.map(x=>x.gt.pre);
    events.push({context:ctx,method,nuisance,regime,trajectories:perSeed.length,greaterOrEqual:{recall:bootstrap(geRecall),restrictedMeanDelay:bootstrap(geDelay),preOnsetFalseAlarm:preOnsetSummary(gePre)},strictGreater:{recall:bootstrap(gtRecall),restrictedMeanDelay:bootstrap(gtDelay),preOnsetFalseAlarm:preOnsetSummary(gtPre)},pairedRecallDifference:{estimate:abl01Mean(geRecall.map((x,i)=>x-gtRecall[i])),interval:bootstrap(geRecall.map((x,i)=>x-gtRecall[i]))}});
   }
  }
 }
 return{schema:'m15.3.6g1e2-5-4-abl01-v1',milestone:'M15.3.6G.1E.2.5.4',experiment:'ABL-01 fixed threshold tie ablation',sourceReportSchema:frozenReport.schema,method:'fixed-nominal-control',calibrationSeeds:128,confirmationSeeds:64,blindSeedsAccessed:false,reservedFinalTestSeedsAccessed:false,thresholdsChanged:false,scoreFunctionChanged:false,observationsPaired:true,comparatorConditions:['score >= frozen threshold','score > frozen threshold'],calibration,scoreSupport:support,stationary,events,conclusion:{thresholdAtMaximumSupport:calibration.every(x=>x.thresholdEqualsMaximumSupport),anyScoreSupportAboveThreshold:calibration.some(x=>x.strictlyAboveThresholdSupportCount>0),strictGreaterEliminatesAllFixedDetectorAlarms:stationary.every(x=>x.strictGreater.falseAlarm.estimate===0)&&events.every(x=>x.strictGreater.recall.estimate===0),causalInterpretation:'Comparator equality contribution is identified by paired outcomes. If the threshold is the maximum attainable score, strict > removes all alarms but also all detections; therefore comparator replacement alone is not a valid correction.',promotionAuthorized:false},limitations:['Only the fixed nominal method is evaluated.','This is a deterministic synthetic diagnostic, not real-world validation.','No thresholds, seeds, observations, score functions or detector state updates are changed.','Paired bootstrap intervals are marginal and not simultaneous across strata.']};
}


// ABL-02: controlled adaptive-Dirichlet update ablations. These are offline
// diagnostics; the production detector and frozen thresholds are unchanged.
const ABL02_VARIANTS=Object.freeze([
 {id:'current',decay:.985,pseudo:.015,freezeAfterOnset:false},
 {id:'freeze-after-onset',decay:.985,pseudo:.015,freezeAfterOnset:true},
 {id:'no-decay',decay:1,pseudo:.015,freezeAfterOnset:false},
 {id:'no-pseudo-increment',decay:.985,pseudo:0,freezeAfterOnset:false},
 {id:'no-decay-no-pseudo',decay:1,pseudo:0,freezeAfterOnset:false}
]);
function adaptiveDirichletDiagnosticScores(seq,ctx,variant,onset=null){
 const counts=base(ctx).map(x=>x*12),scores=[];
 for(let t=0;t<seq.length;t++){
  const x=seq[t];
  if(x===null){scores.push(0);continue;}
  const i=C.indexOf(x),total=counts.reduce((a,b)=>a+b,0);
  const score=-Math.log(Math.max(.005,counts[i]/total))/4;
  scores.push(score);
  const frozen=variant.freezeAfterOnset&&onset!==null&&t>=onset;
  if(!frozen){
   for(let j=0;j<3;j++)counts[j]=variant.decay*counts[j]+(j===i?1:0);
   counts[i]+=variant.pseudo;
  }
 }
 return scores;
}
export function runAdaptiveDirichletAbsorptionAblation(frozenReport){
 if(frozenReport?.schema!==DESIGN.schema)throw Error('ABL-02 requires the frozen 2.5.2F report');
 if(frozenReport.design?.reservedFinalTestSeedsAccessed!==false)throw Error('reserved final-test seed invariant');
 if(frozenReport.design?.calibrationSeeds?.join(',')!==DESIGN.calibrationSeeds.join(','))throw Error('calibration seed partition mismatch');
 if(frozenReport.design?.confirmationSeeds?.join(',')!==DESIGN.confirmationSeeds.join(','))throw Error('confirmation seed partition mismatch');
 const calibration=DESIGN.contexts.map(context=>{
  const row=frozenReport.calibration.find(x=>x.context===context&&x.method==='adaptive-dirichlet');
  if(!row||!Number.isFinite(row.threshold))throw Error('missing frozen adaptive threshold for '+context);
  return{context,method:'adaptive-dirichlet',threshold:row.threshold,frozenThreshold:row.threshold,calibrationSeedClusters:128};
 });
 const stationary=[],events=[],paired=[];
 for(const context of DESIGN.contexts){
  const threshold=calibration.find(x=>x.context===context).threshold;
  for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift']){
   const trajectories=DESIGN.confirmationSeeds.map(seed=>{
    const seq=sample(seed,context,'stationary',nuisance);
    const scoresByVariant=ABL02_VARIANTS.map(v=>({variant:v.id,scores:adaptiveDirichletDiagnosticScores(seq,context,v,null)}));
    const baseline=scoreObservationStream(seq,'adaptive-dirichlet',context);
    if(scoresByVariant[0].scores.some((x,i)=>Math.abs(x-baseline[i])>1e-12))throw Error('ABL-02 current variant does not reproduce frozen adaptive detector');
    return scoresByVariant.map(x=>({variant:x.variant,alarm:findAlarms(x.scores,threshold).length>0?1:0,meanScore:abl01Mean(x.scores),maxScore:max(x.scores)}));
   });
   for(const v of ABL02_VARIANTS){
    const outcomes=trajectories.map(row=>row.find(x=>x.variant===v.id));
    stationary.push({context,method:'adaptive-dirichlet',variant:v.id,nuisance,trajectories:64,falseAlarm:bootstrap(outcomes.map(x=>x.alarm)),meanScore:bootstrap(outcomes.map(x=>x.meanScore)),maximumScore:bootstrap(outcomes.map(x=>x.maxScore))});
   }
   paired.push({context,nuisance,endpoint:'stationary-false-alarm',comparisons:ABL02_VARIANTS.slice(1).map(v=>({variant:v.id,pairedDifference:bootstrap(trajectories.map(row=>row[0].alarm-row.find(x=>x.variant===v.id).alarm))}))});
  }
  for(const nuisance of ['clean','autocorrelation','missingness','sensorNoise','classShift','drift'])for(const regime of DESIGN.regimes){
   const onset=regime==='delayed-state'?DESIGN.delayedOnset:DESIGN.onset,eps=episodes(regime);
   const trajectories=DESIGN.confirmationSeeds.map(seed=>{
    const seq=sample(seed,context,regime,nuisance);
    const rows=ABL02_VARIANTS.map(v=>{
     const scores=adaptiveDirichletDiagnosticScores(seq,context,v,onset),alarms=findAlarms(scores,threshold);
     const hits=eps.map(([start,end])=>alarms.some(a=>a>=start&&a<end)?1:0);
     const delays=restrictedEpisodeDelays(alarms,eps);
     const pre=alarms.some(a=>a<onset)?1:0;
     const preScores=scores.slice(0,onset),early=scores.slice(onset,Math.min(scores.length,onset+30)),late=scores.slice(Math.min(scores.length,onset+30),Math.min(scores.length,onset+60));
     return{variant:v.id,recall:abl01Mean(hits),delay:abl01Mean(delays),preAlarm:pre,preOnsetMeanScore:preScores.length?abl01Mean(preScores):0,postOnset0to30MeanScore:early.length?abl01Mean(early):0,postOnset30to60MeanScore:late.length?abl01Mean(late):0,postOnsetPeakScore:max(scores.slice(onset))};
    });
    const baseline=scoreObservationStream(seq,'adaptive-dirichlet',context);
    const current=adaptiveDirichletDiagnosticScores(seq,context,ABL02_VARIANTS[0],onset);
    if(current.some((x,i)=>Math.abs(x-baseline[i])>1e-12))throw Error('ABL-02 current event variant does not reproduce frozen adaptive detector');
    return rows;
   });
   for(const v of ABL02_VARIANTS){
    const rows=trajectories.map(row=>row.find(x=>x.variant===v.id));
    events.push({context,method:'adaptive-dirichlet',variant:v.id,nuisance,regime,trajectories:64,recall:bootstrap(rows.map(x=>x.recall)),restrictedMeanDelay:bootstrap(rows.map(x=>x.delay)),preOnsetFalseAlarm:preOnsetSummary(rows.map(x=>x.preAlarm)),scoreTrajectory:{preOnsetMean:bootstrap(rows.map(x=>x.preOnsetMeanScore)),postOnset0to30Mean:bootstrap(rows.map(x=>x.postOnset0to30MeanScore)),postOnset30to60Mean:bootstrap(rows.map(x=>x.postOnset30to60MeanScore)),postOnsetPeak:bootstrap(rows.map(x=>x.postOnsetPeakScore))}});
   }
   paired.push({context,nuisance,regime,endpoint:'event-recall',comparisons:ABL02_VARIANTS.slice(1).map(v=>({variant:v.id,pairedDifference:bootstrap(trajectories.map(row=>row[0].recall-row.find(x=>x.variant===v.id).recall))}))});
   paired.push({context,nuisance,regime,endpoint:'restricted-mean-delay',comparisons:ABL02_VARIANTS.slice(1).map(v=>({variant:v.id,pairedDifference:bootstrap(trajectories.map(row=>row[0].delay-row.find(x=>x.variant===v.id).delay))}))});
  }
 }
 const freeze=events.filter(x=>x.variant==='freeze-after-onset');
 return{schema:'m15.3.6g1e2-5-5-abl02-v1',milestone:'M15.3.6G.1E.2.5.5',experiment:'adaptive Dirichlet baseline absorption controlled ablation',sourceReportSchema:frozenReport.schema,method:'adaptive-dirichlet',calibration,variants:ABL02_VARIANTS,calibrationSeeds:128,confirmationSeeds:64,blindSeedsAccessed:false,reservedFinalTestSeedsAccessed:false,thresholdsChanged:false,scoreFunctionChanged:false,observationsPaired:true,oracleOnsetUsedOnlyForFreezeIntervention:true,oracleFreezeIsDeployable:false,stationary,events,pairedComparisons:paired,conclusion:{currentVariantReproducesFrozenDetector:true,freezeAfterOnsetRows:freeze.length,baselineAbsorptionSupported:false,baselineAbsorptionRefuted:false,causalInterpretation:'Compare frozen-baseline intervention against isolated decay and pseudo-count changes. A pattern in which freeze-after-onset preserves or restores event evidence while current adaptation loses it supports post-onset baseline absorption; decay and pseudo-count contrasts identify which update component contributes. The oracle freeze is diagnostic only and cannot be deployed.',promotionAuthorized:false},limitations:['Synthetic categorical streams only; no real-world claim.','Only confirmation seeds are used; blind and reserved final-test partitions remain untouched.','Thresholds are the original adaptive calibration thresholds and are not retuned for any intervention.','Freeze-after-onset uses the known simulated onset as an oracle intervention, not as detector input.','Bootstrap intervals are marginal, not simultaneous across strata.']};
}

export function scoreAdaptiveDirichletDiagnosticStream(seq,ctx,variantId='current',onset=null){const variant=ABL02_VARIANTS.find(x=>x.id===variantId);if(!variant)throw Error('unknown ABL-02 variant: '+variantId);return adaptiveDirichletDiagnosticScores(seq,ctx,variant,onset);}

const ABL021_CANDIDATES=Object.freeze([
 {id:'trajectory-max-q90',q:.90,kind:'max'},
 {id:'trajectory-max-q95',q:.95,kind:'max'},
 {id:'trajectory-max-q975',q:.975,kind:'max'},
 {id:'pooled-observation-q99',q:.99,kind:'observation'},
 {id:'pooled-observation-q995',q:.995,kind:'observation'},
 {id:'pooled-observation-q999',q:.999,kind:'observation'}
]);
const ABL021_NUISANCE=['clean','autocorrelation','missingness','sensorNoise','classShift','drift'];
function quantileSorted(sorted,q){
 if(!sorted.length)return NaN;
 return sorted[Math.min(sorted.length-1,Math.ceil(q*sorted.length)-1)];
}
function abl021Describe(values){
 const s=[...values].sort((a,b)=>a-b);
 return{count:s.length,min:s[0],q50:quantileSorted(s,.5),q90:quantileSorted(s,.9),q95:quantileSorted(s,.95),q99:quantileSorted(s,.99),max:s[s.length-1],uniqueSupport:[...new Set(s)]};
}
function abl021Auc(positive,negative){
 let wins=0,ties=0;
 for(const p of positive)for(const n of negative){if(p>n)wins++;else if(p===n)ties++;}
 return(wins+.5*ties)/(positive.length*negative.length);
}
function abl021BootstrapThresholds(clusters,quantiles,seed,pooled=false){
 const r=rng(seed),valuesByQuantile=quantiles.map(()=>[]);
 for(let b=0;b<1000;b++){
  const draw=[];
  for(let i=0;i<clusters.length;i++){
   const selected=clusters[Math.floor(r()*clusters.length)];
   if(pooled){
    for(const value of selected)draw.push(value);
   }else draw.push(selected);
  }
  draw.sort((a,b)=>a-b);
  for(let i=0;i<quantiles.length;i++)valuesByQuantile[i].push(quantileSorted(draw,quantiles[i]));
 }
 return quantiles.map((q,i)=>({q,lower95:quantile(valuesByQuantile[i],.025),median:quantile(valuesByQuantile[i],.5),upper95:quantile(valuesByQuantile[i],.975),replicates:1000,unit:'resampled calibration seed clusters',resampling:'shared deterministic cluster draws across quantile candidates'}));
}
export function runScoreCeilingCalibrationIdentifiability(frozenReport){
 if(frozenReport?.schema!==DESIGN.schema)throw Error('ABL-02.1 requires the frozen 2.5.2F report');
 if(frozenReport.design?.reservedFinalTestSeedsAccessed!==false)throw Error('reserved final-test seed invariant');
 if(frozenReport.design?.calibrationSeeds?.join(',')!==DESIGN.calibrationSeeds.join(','))throw Error('calibration seed partition mismatch');
 if(frozenReport.design?.confirmationSeeds?.join(',')!==DESIGN.confirmationSeeds.join(','))throw Error('confirmation seed partition mismatch');
 if(frozenReport.design?.blindSeeds?.join(',')!==DESIGN.blindSeeds.join(','))throw Error('blind seed partition mismatch');
 const calibration=[],thresholdSupport=[],stationary=[],events=[],separation=[],thresholds={};
 for(const context of DESIGN.contexts){
  const maxClusters=[],scoreClusters=[];
  for(const seed of DESIGN.calibrationSeeds){
   const scores=[];let seedMax=0;
   for(const nuisance of ABL021_NUISANCE){
    const stream=scoreObservationStream(sample(seed,context,'stationary',nuisance),'adaptive-dirichlet',context);
    for(const value of stream)scores.push(value);
    seedMax=Math.max(seedMax,max(stream));
   }
   maxClusters.push(seedMax);scoreClusters.push(scores);
  }
  const pooled=[];
  for(const cluster of scoreClusters)for(const value of cluster)pooled.push(value);
  const frozen=frozenReport.calibration.find(x=>x.context===context&&x.method==='adaptive-dirichlet');
  if(!frozen||Math.abs(frozen.threshold-quantile(maxClusters,.95))>1e-12)throw Error('ABL-02.1 cannot reproduce frozen q95 trajectory-maximum threshold for '+context);
  const sortedMaxClusters=[...maxClusters].sort((a,b)=>a-b);
  const sortedPooled=[...pooled].sort((a,b)=>a-b);
  const trajectoryQs=[.90,.95,.975],observationQs=[.99,.995,.999];
  const trajectoryStability=abl021BootstrapThresholds(maxClusters,trajectoryQs,99101,false);
  const observationStability=abl021BootstrapThresholds(scoreClusters,observationQs,99102,true);
  const candidates=ABL021_CANDIDATES.map(c=>{
   const threshold=c.kind==='max'?quantileSorted(sortedMaxClusters,c.q):quantileSorted(sortedPooled,c.q);
   const stability=(c.kind==='max'?trajectoryStability:observationStability).find(x=>x.q===c.q);
   return{id:c.id,quantile:c.q,kind:c.kind,threshold,thresholdStability95:stability,calibrationSeedClusters:128,calibrationObservations:pooled.length};
  });
  thresholds[context]=candidates;
  thresholdSupport.push({context,scoreDistribution:abl021Describe(pooled),trajectoryMaximumDistribution:abl021Describe(maxClusters),scoreCeilingObserved:max(pooled),frozenQ95Threshold:frozen.threshold,candidateThresholds:candidates});
  calibration.push({context,method:'adaptive-dirichlet',frozenQ95Threshold:frozen.threshold,candidates});
 }
 for(const context of DESIGN.contexts)for(const candidate of ABL021_CANDIDATES){
  const threshold=thresholds[context].find(x=>x.id===candidate.id).threshold;
  for(const nuisance of ABL021_NUISANCE){
   const stationaryOutcomes=DESIGN.confirmationSeeds.map(seed=>findAlarms(scoreObservationStream(sample(seed,context,'stationary',nuisance),'adaptive-dirichlet',context),threshold).length?1:0);
   const falseAlarm=bootstrap(stationaryOutcomes);
   stationary.push({context,candidate:candidate.id,nuisance,trajectories:64,falseAlarm,gatePass:falseAlarm.upper95<=.05});
   for(const regime of DESIGN.regimes){
    const onset=regime==='delayed-state'?DESIGN.delayedOnset:DESIGN.onset,eps=episodes(regime);
    const outcomes=DESIGN.confirmationSeeds.map(seed=>{
     const scores=scoreObservationStream(sample(seed,context,regime,nuisance),'adaptive-dirichlet',context),alarms=findAlarms(scores,threshold);
     const hits=eps.map(([a,b])=>alarms.some(x=>x>=a&&x<b)?1:0),delays=restrictedEpisodeDelays(alarms,eps);
     return{recall:abl01Mean(hits),delay:abl01Mean(delays),pre:alarms.some(x=>x<onset)?1:0};
    });
    const recall=bootstrap(outcomes.map(x=>x.recall)),delay=bootstrap(outcomes.map(x=>x.delay)),pre=preOnsetSummary(outcomes.map(x=>x.pre));
    const gate={recallPass:recall.lower95>=RECALL_FLOORS[regime],delayPass:delay.upper95<=60,preOnsetPass:pre.upper95<=.05};
    gate.allPass=gate.recallPass&&gate.delayPass&&gate.preOnsetPass;
    events.push({context,candidate:candidate.id,nuisance,regime,trajectories:64,recall,restrictedMeanDelay:delay,preOnsetFalseAlarm:pre,gate});
   }
  }
 }
 for(const context of DESIGN.contexts)for(const nuisance of ABL021_NUISANCE)for(const regime of DESIGN.regimes){
  const onset=regime==='delayed-state'?DESIGN.delayedOnset:DESIGN.onset,normal=[],pre=[],post=[],postMean=[];
  for(const seed of DESIGN.confirmationSeeds){
   const n=scoreObservationStream(sample(seed,context,'stationary',nuisance),'adaptive-dirichlet',context);
   const e=scoreObservationStream(sample(seed,context,regime,nuisance),'adaptive-dirichlet',context);
   normal.push(max(n));pre.push(max(e.slice(0,onset)));post.push(max(e.slice(onset)));postMean.push(abl01Mean(e.slice(onset)));
  }
  separation.push({context,nuisance,regime,trajectories:64,stationaryMaximum:abl021Describe(normal),eventPreOnsetMaximum:abl021Describe(pre),eventPostOnsetMaximum:abl021Describe(post),eventPostOnsetMean:abl021Describe(postMean),aucPostMaximumVsStationaryMaximum:abl021Auc(post,normal),aucPreMaximumVsStationaryMaximum:abl021Auc(pre,normal)});
 }
 const candidateSummary=ABL021_CANDIDATES.map(c=>{
  const st=stationary.filter(x=>x.candidate===c.id),ev=events.filter(x=>x.candidate===c.id);
  return{candidate:c.id,stationaryFalseAlarmFailures:st.filter(x=>!x.gatePass).length,stationaryStrata:st.length,recallFailures:ev.filter(x=>!x.gate.recallPass).length,delayFailures:ev.filter(x=>!x.gate.delayPass).length,preOnsetFailures:ev.filter(x=>!x.gate.preOnsetPass).length,eventStrata:ev.length,allStrataPass:st.every(x=>x.gatePass)&&ev.every(x=>x.gate.allPass)};
 });
 return{schema:'m15.3.6g1e2-5-6-abl021-v1',milestone:'M15.3.6G.1E.2.5.6',experiment:'score ceiling and calibration identifiability',sourceReportSchema:frozenReport.schema,method:'adaptive-dirichlet',calibrationSeeds:128,confirmationSeeds:64,blindSeedsAccessed:false,reservedFinalTestSeedsAccessed:false,calibrationAndConfirmationDisjoint:true,blindAndOtherPartitionsDisjoint:true,thresholdsChanged:false,scoreFunctionChanged:false,productionDetectorChanged:false,candidateSelectionPerformed:false,promotionAuthorized:false,acceptancePolicy:{stationaryFalseAlarmUpper95Max:.05,preOnsetFalseAlarmUpper95Max:.05,restrictedMeanDelayUpper95Max:60,recallFloors:RECALL_FLOORS,allContextAllStratum:true},candidateDefinitions:ABL021_CANDIDATES,calibration,thresholdSupport,stationary,events,separation,candidateSummary,conclusion:{frozenThresholdReproduced:true,scoreCeilingIdentifiability:'pending-evidence-review',thresholdSelection:'No candidate selected; candidates are predeclared diagnostics only.',causalClaim:'Not established until confirmation evidence is inspected.',detectorPromotionAuthorized:false},limitations:['Synthetic categorical streams only; no real-world claim.','Candidate thresholds are fitted only on 128 calibration seed clusters and frozen before confirmation.','Confirmation data are evaluation only and are not used to select or refit a candidate.','Blind and reserved final-test partitions remain untouched.','Observation-quantile bootstrap retains all nuisance observations within resampled seed clusters.','Bootstrap intervals are marginal, not simultaneous across strata.','No candidate threshold is proposed for production.']};
}

// Narrow, label-free generator adapter for the 2.5.7 controlled comparison.
export function m15ControlledGeneratorStream(seed, context, regime, nuisance) {
  if (!DESIGN.contexts.includes(context)) throw new RangeError('unknown context');
  if (![...DESIGN.regimes, 'stationary'].includes(regime)) throw new RangeError('unknown regime');
  if (!['clean','autocorrelation','missingness','sensorNoise','classShift','drift'].includes(nuisance)) throw new RangeError('unknown nuisance family');
  return sample(seed, context, regime, nuisance);
}
export function m15ControlledContextPrior(context) { return [...base(context)]; }
export const M15_CONTROLLED_NUISANCE_FAMILIES = Object.freeze(['clean','autocorrelation','missingness','sensorNoise','classShift','drift']);
export const M15_CONTROLLED_RECALL_FLOORS = RECALL_FLOORS;
