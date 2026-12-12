import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { memoryUsage, cpuUsage } from 'node:process';
import { OnlineFeatureDiscovery } from './representation-discovery.mjs';
import { ClmSqliteStore } from './clm-sqlite-store.mjs';

const HELD_OUT = new Set(['0:2', '1:0', '2:3', '3:1']);
const ADAPT_PAIRS = ['0:0','0:1','1:1','1:2','2:0','2:2','3:0','3:3'];
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const mean = a => a.reduce((s,v)=>s+v,0)/a.length;
const allPairs = () => Array.from({length:4},(_,key)=>Array.from({length:4},(_,lock)=>({key,lock,id:`${key}:${lock}`,y:Number(key%2===lock%2)}))).flat();
function seededPermutation(seed) {
  const p=[0,1,2,3,4,5,6,7]; let s=(seed ^ 0x9e3779b9)>>>0;
  for(let i=p.length-1;i>0;i--){s=(Math.imul(1664525,s)+1013904223)>>>0;const j=Math.floor(s/4294967296*(i+1));[p[i],p[j]]=[p[j],p[i]];}
  return p;
}
function encode(pair, permutation) {
  const raw=[pair.key%2,Math.floor(pair.key/2),0,0,pair.lock%2,Math.floor(pair.lock/2),0,0];
  const x=Array(8).fill(0); for(let i=0;i<8;i++)x[permutation[i]]=raw[i];
  return {x,action:[1,0],y:pair.y};
}
function rows(pairs, permutation, repeats=1) {
  const base=pairs.map(p=>encode(p,permutation)); return Array.from({length:repeats},()=>base.map(r=>({...r,x:r.x.slice(),action:r.action.slice()}))).flat();
}
function evaluate(model, pairs, permutation) {
  const data=pairs.map(p=>encode(p,permutation));
  const predictions=data.map(r=>model.predict(r.x,r.action));
  const decisions=predictions.map(v=>v>=.5);
  return {mae:mean(data.map((r,i)=>Math.abs(r.y-predictions[i]))),accuracy:mean(data.map((r,i)=>Number(decisions[i]===Boolean(r.y)))),predictions};
}
function fixedLinear(rowsIn) {
  const m=new OnlineFeatureDiscovery();
  for(const r of rowsIn)m.accumulate(r.x,r.action,r.y);
  const indices=Array.from({length:11},(_,i)=>i), w=m.fitSelected(indices);
  return {predict(x,a){const f=(awaitlessFeatures(x,a));return dot(indices.map(i=>f[i]),w);}};
}
function awaitlessFeatures(x,a) {
  const f=[1,...x,...a];for(let i=0;i<8;i++)for(let j=i;j<8;j++)f.push(x[i]*x[j]);for(let i=0;i<8;i++)for(let j=0;j<2;j++)f.push(x[i]*a[j]);f.push(a[0]*a[1]);return f;
}
function shuffledOutcome(rowsIn) {
  const ys=rowsIn.map(r=>r.y);return rowsIn.map((r,i)=>({...r,y:ys[(i+1)%ys.length]}));
}
function scorePredictions(model,pairs,permutation){return evaluate(model,pairs,permutation);}
function oneSeed(seed) {
  const pairs=allPairs(), train=pairs.filter(p=>!HELD_OUT.has(p.id)), held=pairs.filter(p=>HELD_OUT.has(p.id));
  const mappingA=[0,1,2,3,4,5,6,7], mappingB=seededPermutation(seed);
  if ((mappingB[0]===0&&mappingB[4]===4)||(mappingB[0]===4&&mappingB[4]===0)) mappingB.reverse();
  const stageA=rows(train,mappingA,20), adaptSet=pairs.filter(p=>ADAPT_PAIRS.includes(p.id)), stageB=rows(adaptSet,mappingB,20);
  const model=new OnlineFeatureDiscovery({selectionPenalty:1});
  for(const r of stageA)model.observe(r.x,r.action,r.y);
  const beforeAdapt=evaluate(model,held,mappingB);
  const noAdapt=model;
  const dir=mkdtempSync(join(tmpdir(),'brain-os-e2e2-'));const db=join(dir,'learner.sqlite');
  const heap0=memoryUsage().heapUsed,cpu0=cpuUsage(),t0=performance.now();
  let stageBAbsoluteError=0;
  for(const r of stageB){const prediction=model.predict(r.x,r.action);stageBAbsoluteError+=Math.abs(r.y-prediction);model.observe(r.x,r.action,r.y);}
  const stageBMae=stageBAbsoluteError/stageB.length;
  const store=new ClmSqliteStore(db);store.save(model);store.close();
  const restoredStore=new ClmSqliteStore(db),restored=restoredStore.load();restoredStore.close();
  const recovery=Math.max(...held.map(p=>Math.abs(model.predict(encode(p,mappingB).x,[1,0])-restored.predict(encode(p,mappingB).x,[1,0]))));
  const adapted=evaluate(restored,held,mappingB);
  const linear=fixedLinear([...stageA,...stageB]);
  const shuffled=fixedLinear(shuffledOutcome([...stageA,...stageB]));
  const linearScore=scorePredictions(linear,held,mappingB), shuffledScore=scorePredictions(shuffled,held,mappingB);
  const cpu=cpuUsage(cpu0),elapsedMs=performance.now()-t0,heapDeltaBytes=memoryUsage().heapUsed-heap0,sqliteBytes=statSync(db).size;
  const result={seed,adaptedAccuracy:adapted.accuracy,adaptedMae:adapted.mae,noAdaptAccuracy:beforeAdapt.accuracy,noAdaptMae:beforeAdapt.mae,alwaysInteractAccuracy:0.5,alwaysWaitAccuracy:0.5,linearMae:linearScore.mae,shuffledMae:shuffledScore.mae,selectedFeatures:restored.selected,updates:restored.updates,restartMaxAbsDifference:recovery,sqliteBytes,elapsedMs,cpuUserMicros:cpu.user,cpuSystemMicros:cpu.system,heapDeltaBytes,parameterCount:restored.parameterCount,stageBPrequentialMae:stageBMae};
  rmSync(dir,{recursive:true,force:true});return result;
}
export function runE2E2({seeds=Array.from({length:20},(_,i)=>4101+i)}={}) {
  const started=performance.now(), results=seeds.map(oneSeed);
  const meanOf=k=>mean(results.map(r=>r[k]));
  const pass=results.every(r=>r.adaptedAccuracy===1&&r.restartMaxAbsDifference===0&&r.noAdaptAccuracy<1);
  return {experiment:'BRAIN-OS E2E-2 Autonomous Representation Adaptation',protocolVersion:'1.0-frozen-before-run',learner:'CLM v0.1.1 OnlineFeatureDiscovery; unchanged implementation',seeds:results.length,pass,acceptance:{allSeedsHeldOutAccuracy100Percent:results.every(r=>r.adaptedAccuracy===1),allSeedsExactSQLiteRecovery:results.every(r=>r.restartMaxAbsDifference===0),noAdaptControlBelowPerfect:results.every(r=>r.noAdaptAccuracy<1)},summary:{adaptedAccuracyMean:meanOf('adaptedAccuracy'),adaptedMaeMean:meanOf('adaptedMae'),noAdaptAccuracyMean:meanOf('noAdaptAccuracy'),noAdaptMaeMean:meanOf('noAdaptMae'),linearOnlyMaeMean:meanOf('linearMae'),shuffledOutcomeMaeMean:meanOf('shuffledMae'),meanSelectedFeatures:meanOf('parameterCount'),meanElapsedMs:meanOf('elapsedMs'),meanHeapDeltaBytes:meanOf('heapDeltaBytes'),meanSqliteBytes:meanOf('sqliteBytes')},results};
}
if(import.meta.url===new URL(process.argv[1], 'file:').href) { const result=runE2E2(); console.log(JSON.stringify(result,null,2)); if(!result.pass) process.exitCode=1; }
