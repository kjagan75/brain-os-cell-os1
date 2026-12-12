import {performance} from 'node:perf_hooks';
import {cpuUsage,memoryUsage} from 'node:process';
import {mkdtempSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {OnlineFeatureDiscovery,candidateFeatures} from './representation-discovery.mjs';
import {generateRows} from './representation-discovery-world.mjs';
import {ClmSqliteStore} from './clm-sqlite-store.mjs';

const PENALTIES=[1,2,4,8,16];
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const ci=a=>{const m=mean(a),sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/Math.max(1,a.length-1));return {mean:m,sd,ci95:[m-1.96*sd/Math.sqrt(a.length),m+1.96*sd/Math.sqrt(a.length)]};};
const mae=(predict,rows)=>rows.reduce((s,r)=>s+Math.abs(r.y-predict(r.x,r.action)),0)/rows.length;
function fitFixed(rows,indices){const m=new OnlineFeatureDiscovery();for(const r of rows)m.accumulate(r.x,r.action,r.y);const w=m.fitSelected(indices);return {predict:(x,a)=>{const f=candidateFeatures(x,a);return indices.reduce((s,k,j)=>s+f[k]*w[j],0);}};}
function shuffle(a,seed){let s=seed>>>0;const rand=()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};const out=a.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
const errors=(predict,rows)=>rows.map(r=>Math.abs(r.y-predict(r.x,r.action)));
function train(rows,penalty=1){const m=new OnlineFeatureDiscovery({selectionPenalty:penalty});for(const r of rows)m.accumulate(r.x,r.action,r.y);m.refit();return m;}
function choosePenalty(training,calibration){
 const candidates=PENALTIES.map(p=>{const model=train(training,p),e=errors((x,a)=>model.predict(x,a),calibration);return {penalty:p,model,errors:e,mae:mean(e),count:model.parameterCount};});
 const best=candidates.reduce((a,b)=>b.mae<a.mae?b:a);
 const se=Math.sqrt(best.errors.reduce((s,x)=>s+(x-best.mae)**2,0)/Math.max(1,best.errors.length-1))/Math.sqrt(best.errors.length);
 const eligible=candidates.filter(c=>c.mae<=best.mae+se);
 eligible.sort((a,b)=>a.count-b.count||b.penalty-a.penalty);
 return {penalty:eligible[0].penalty,diagnostics:candidates.map(({penalty,mae,count})=>({penalty,mae,count})),minimumCalibrationMae:best.mae,oneStandardError:se};
}
function familyStats(model,held){
 const groups={sensorPair:model.selected.filter(i=>i>=11&&i<=46),sensorAction:model.selected.filter(i=>i>=47&&i<=62),actionPair:model.selected.filter(i=>i===63)};
 const out={};
 for(const [name,indices] of Object.entries(groups)){
  const reduced=model.selected.filter(i=>!indices.includes(i));
  const weights=model.fitSelected(reduced);
  const pred=(x,a)=>{const f=candidateFeatures(x,a);return reduced.reduce((s,k,j)=>s+f[k]*weights[j],0);};
  out[name]={selectedCount:indices.length,selected:indices,ablationMae:mae(pred,held),fullModelMae:mae((x,a)=>model.predict(x,a),held),ablationPenalty:mae(pred,held)-mae((x,a)=>model.predict(x,a),held)};
 }
 return out;
}
function nullRateWilson(k,n){const z=1.96,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [Math.max(0,c-h),Math.min(1,c+h)];}
function runSeed(seed){
 const mapA=seed*31+1;
 const warm=generateRows({seed:seed*31+2,mapSeed:mapA,count:700,actionMode:'isolated'});
 const discovery=generateRows({seed:seed*31+3,mapSeed:mapA,count:40,actionMode:'joint'});
 const calibration=generateRows({seed:seed*31+4,mapSeed:mapA,count:300,actionMode:'joint'});
 const held=generateRows({seed:seed*31+5,mapSeed:mapA,count:500,actionMode:'joint'});
 const trainRows=[...warm,...discovery];
 const heapBefore=memoryUsage().heapUsed,cpuBefore=cpuUsage(),timeBefore=performance.now();
 const choice=choosePenalty(trainRows,calibration);
 const model=train([...trainRows,...calibration],choice.penalty);
 const trainElapsedMs=performance.now()-timeBefore,cpuDelta=cpuUsage(cpuBefore);
 const linear=fitFixed([...trainRows,...calibration],[...Array(11).keys()]);
 const selectedCount=model.parameterCount;
 const interactionSelected=model.selected.some(i=>i>=11);
 const fam=familyStats(model,held);
 const heldMae=mae((x,a)=>model.predict(x,a),held),linearMae=mae(linear.predict,held);
 const randomIndices=shuffle([...Array(53).keys()].map(i=>i+11),seed*991).slice(0,Math.max(0,selectedCount-11));
 const random=train([...trainRows,...calibration],16);
 const randomKeep=[...Array(11).keys(),...randomIndices];
 const randomWeights=random.fitSelected(randomKeep);
 const randomPredict=(x,a)=>{const f=candidateFeatures(x,a);return randomKeep.reduce((s,k,j)=>s+f[k]*randomWeights[j],0);};
 const nullMap=seed*31+6;
 const nullTrain=generateRows({seed:seed*31+7,mapSeed:nullMap,count:700,gamma:0,actionMode:'isolated'}).concat(generateRows({seed:seed*31+8,mapSeed:nullMap,count:40,gamma:0,actionMode:'joint'}));
 const nullCal=generateRows({seed:seed*31+9,mapSeed:nullMap,count:300,gamma:0,actionMode:'joint'});
 const nullHeld=generateRows({seed:seed*31+10,mapSeed:nullMap,count:300,gamma:0,actionMode:'joint'});
 const nullChoice=choosePenalty(nullTrain,nullCal);
 const nullModel=train([...nullTrain,...nullCal],nullChoice.penalty),nullLinear=fitFixed([...nullTrain,...nullCal],[...Array(11).keys()]);
 const nullNonlinear=nullModel.selected.some(i=>i>=11);
 const mapB=seed*31+11;
 const mapAProbe=generateRows({seed:seed*31+12,mapSeed:mapA,count:200,actionMode:'joint'});
 const mapBBefore=generateRows({seed:seed*31+13,mapSeed:mapB,count:200,actionMode:'joint'});
 const mapBAdapt=generateRows({seed:seed*31+14,mapSeed:mapB,count:40,actionMode:'joint'});
 const mapBAfter=generateRows({seed:seed*31+15,mapSeed:mapB,count:400,actionMode:'joint'});
 const beforeB=mae((x,a)=>model.predict(x,a),mapBBefore);
 let prequentialB=0;
 for(const r of mapBAdapt){prequentialB+=Math.abs(r.y-model.predict(r.x,r.action));model.observe(r.x,r.action,r.y);}
 const afterB=mae((x,a)=>model.predict(x,a),mapBAfter);
 const retainedA=mae((x,a)=>model.predict(x,a),mapAProbe);
 const freshB=train(mapBAdapt,choice.penalty);
 const freshBMae=mae((x,a)=>freshB.predict(x,a),mapBAfter);
 const dir=mkdtempSync(join(tmpdir(),'clm-v011-')),db=join(dir,'model.sqlite');
 let sqliteBytes=0;
 try{const store=new ClmSqliteStore(db);store.save(model);store.close();sqliteBytes=statSync(db).size;}finally{rmSync(dir,{recursive:true,force:true});}
 return {seed,calibration:choice,heldOut:{adaptiveMae:heldMae,linearMae,relativeImprovement:(linearMae-heldMae)/linearMae,randomFeatureMae:mae(randomPredict,held)},selectedCount,selected:model.selected,featureFamilies:fam,nullWorld:{penalty:nullChoice.penalty,nonlinearSelected:nullNonlinear,mae:mae((x,a)=>nullModel.predict(x,a),nullHeld),linearMae:mae(nullLinear.predict,nullHeld)},changedMapping:{beforeAdaptationMae:beforeB,adaptationPrequentialMae:prequentialB/mapBAdapt.length,afterAdaptationMae:afterB,freshLearnerMae:freshBMae,oldMappingRetentionMae:retainedA},resources:{trainingAndSelectionElapsedMs:trainElapsedMs,cpuUserMicros:cpuDelta.user,cpuSystemMicros:cpuDelta.system,heapDeltaBytes:memoryUsage().heapUsed-heapBefore,sqliteBytes},retainedObservationRows:model.retainedObservationRows};
}
export function runClmV011(seedCount=20){
 const perSeed=Array.from({length:seedCount},(_,i)=>runSeed(1001+i));
 const aggregates={
  adaptiveHeldMae:ci(perSeed.map(x=>x.heldOut.adaptiveMae)),
  linearHeldMae:ci(perSeed.map(x=>x.heldOut.linearMae)),
  relativeImprovement:ci(perSeed.map(x=>x.heldOut.relativeImprovement)),
  selectedFeatureCount:ci(perSeed.map(x=>x.selectedCount)),
  nullFalseSelectionRate:mean(perSeed.map(x=>Number(x.nullWorld.nonlinearSelected))),
  nullFalseSelectionWilson95:nullRateWilson(perSeed.filter(x=>x.nullWorld.nonlinearSelected).length,seedCount),
  nullRelativeMaeDegradation:ci(perSeed.map(x=>(x.nullWorld.mae-x.nullWorld.linearMae)/Math.max(1e-12,x.nullWorld.linearMae))),
  changedMappingBeforeMae:ci(perSeed.map(x=>x.changedMapping.beforeAdaptationMae)),
  changedMappingAfterMae:ci(perSeed.map(x=>x.changedMapping.afterAdaptationMae)),
  oldMappingRetentionMae:ci(perSeed.map(x=>x.changedMapping.oldMappingRetentionMae)),
  elapsedMs:ci(perSeed.map(x=>x.resources.trainingAndSelectionElapsedMs)),
  heapDeltaBytes:ci(perSeed.map(x=>x.resources.heapDeltaBytes)),
  sqliteBytes:ci(perSeed.map(x=>x.resources.sqliteBytes))
 };
 const acceptance={
  improvesLinearBy20Percent:aggregates.relativeImprovement.mean>=.20&&ci(perSeed.map(x=>x.heldOut.linearMae-x.heldOut.adaptiveMae)).ci95[0]>0,
  medianFeaturesAtMost12:perSeed.map(x=>x.selectedCount).sort((a,b)=>a-b)[Math.floor(seedCount/2)]<=12,
  hardFeatureCap:perSeed.every(x=>x.selectedCount<=16),
  nullFalseSelectionAtMostOne:perSeed.filter(x=>x.nullWorld.nonlinearSelected).length<=1,
  nullMaeDegradationWithinFivePercent:aggregates.nullRelativeMaeDegradation.ci95[1]<=.05,
  noRawRows:perSeed.every(x=>x.retainedObservationRows===0)
 };
 const families={};
 for(const name of ['sensorPair','sensorAction','actionPair'])families[name]={meanSelected:mean(perSeed.map(x=>x.featureFamilies[name].selectedCount)),selectionRate:mean(perSeed.map(x=>Number(x.featureFamilies[name].selectedCount>0))),meanAblationPenalty:mean(perSeed.map(x=>x.featureFamilies[name].ablationPenalty))};
 return {experiment:'CLM v0.1.1 calibration-selected bounded representation discovery',protocol:{seeds:seedCount,seedStart:1001,training:740,calibration:300,heldOut:500,nullHeldOut:300,changedMappingAdaptation:40,penaltyMultipliers:PENALTIES,oneStandardErrorRule:true},aggregates,featureFamilyAggregates:families,acceptance,perSeed};
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runClmV011(Number(process.env.SEEDS||20)),null,2));
