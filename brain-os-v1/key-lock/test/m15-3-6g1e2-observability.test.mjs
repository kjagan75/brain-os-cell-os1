import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runG1E2,mapObservation,observationLogEvidence,scoresFor} from '../src/m15-3-6g1e2-observability.mjs';

test('G.1E.2 separates observation limits, representation loss and detector performance',()=>{
 const path=join(tmpdir(),'m15-3-6g1e2-test.json');
 try{
  const r=runG1E2({outputPath:path}),saved=JSON.parse(readFileSync(path,'utf8'));
  assert.equal(saved.schema,'m15.3.6g1e2-v1');
  assert.equal(r.observability && Object.keys(r.observability).length,20);
  assert.equal(r.design.trainSeeds.length,24);
  assert.equal(r.design.trainingSeedsUsed,false);
  assert.equal(r.design.trainingOmittedBecauseDistributionsAreKnown,true);
  assert.equal(r.design.validationSeeds.length,32);
  assert.equal(r.design.confirmationSeeds.length,64);
  assert.equal(r.design.finalTest19501to19600Accessed,false);
  assert.equal(r.design.confirmationUsedForTuning,false);
  assert.equal(Object.keys(r.candidates).length,8);
  for(const v of Object.values(r.observability)){
   assert.ok(v.full.totalVariation>=0&&v.full.totalVariation<=1);
   assert.ok(v.coarse.totalVariation>=0&&v.coarse.totalVariation<=1);
   assert.ok(v.full.jensenShannon>=0&&v.full.jensenShannon<=Math.log(2)+1e-12);
   assert.ok(v.sequenceOracle.full.length===8);
   assert.ok(v.sequenceOracle.coarse.length===8);
   assert.ok(v.informationLoss.coarseTV<=v.informationLoss.fullTV+1e-12);
   assert.ok(v.full.singleObservationBayesErrorEqualPrior>=0&&v.full.singleObservationBayesErrorEqualPrior<=.5);
  }
  for(const v of Object.values(r.candidates)){
   assert.equal(v.promotable,false);
   assert.ok(v.confirmation.detection>=0&&v.confirmation.detection<=1);
   assert.ok(v.confirmation.stationaryFalseAlarm>=0&&v.confirmation.stationaryFalseAlarm<=1);
   assert.equal(v.confirmationSeedRows.length,64);
   for(const ci of Object.values(v.confidenceIntervals)){
    assert.equal(ci.replicates,2000);
    assert.equal(ci.clusters,64);
    assert.equal(ci.unit,'seed-cluster');
    if(ci.point!==null) assert.ok(ci.lower95<=ci.upper95);
   }
  }
  assert.equal(r.acceptance.promotionAllowed,false);
 }finally{rmSync(path,{force:true});}
});

test('coarse representation cannot increase total variation under deterministic aggregation',()=>{
 const p={expected:.7,degraded:.2,hazard:.1},q={expected:.5,degraded:.3,hazard:.2};
 const agg=x=>({nonhazard:x.expected+x.degraded,hazard:x.hazard});
 const tv=(a,b)=>.5*Object.keys(a).reduce((s,k)=>s+Math.abs(a[k]-b[k]),0);
 assert.ok(tv(agg(p),agg(q))<=tv(p,q)+1e-12);
});

test('coarse likelihood evidence is finite for all raw observation categories',()=>{
 const p={expected:.86,degraded:.12,hazard:.02};
 const q={expected:.64,degraded:.24,hazard:.12};
 for(const observation of ['expected','degraded','hazard']){
  const value=observationLogEvidence(observation,p,q,'coarse-hazard');
  assert.ok(Number.isFinite(value),`non-finite evidence for ${observation}`);
 }
 const expectedEvidence=observationLogEvidence('expected',p,q,'coarse-hazard');
 const degradedEvidence=observationLogEvidence('degraded',p,q,'coarse-hazard');
 const hazardEvidence=observationLogEvidence('hazard',p,q,'coarse-hazard');
 assert.equal(expectedEvidence,degradedEvidence,'expected and degraded must share the same coarse likelihood');
 assert.ok(hazardEvidence>0,'the increased hazard probability must provide positive evidence');
});

test('all coarse detector score streams are finite and respond to a known hazard shift',()=>{
 const observations=Array(180).fill('hazard');
 for(const model of ['window-scan','cusum','persistence','change-point']){
  const scores=scoresFor(observations,'standard-forward','moderate-abrupt','coarse-hazard',model);
  assert.equal(scores.length,observations.length);
  assert.ok(scores.every(Number.isFinite),`${model} produced a non-finite score`);
  assert.ok(Math.max(...scores)>0,`${model} failed to respond to repeated hazard evidence`);
 }
});

test('all eight confirmation candidates contain finite detector metrics and coarse candidates are evaluated',()=>{
 const r=runG1E2({outputPath:join(tmpdir(),'g1e2-integrity-report.json')});
 assert.equal(Object.keys(r.candidates).length,8);
 for(const [key,candidate] of Object.entries(r.candidates)){
  for(const metric of ['detection','missPenalisedRestrictedDelay','stationaryFalseAlarm','preShiftFalseAlarm']){
   assert.ok(Number.isFinite(candidate.confirmation[metric]),`${key} ${metric} is non-finite`);
  }
 }
 for(const model of ['window-scan','cusum','persistence','change-point']){
  const candidate=r.candidates['coarse-hazard|'+model];
  assert.ok(candidate.confirmation.detection>0,`${model} coarse detector has no detections`);
 }
});

test('raw observation mapping is explicit and representation-safe',()=>{
 assert.equal(mapObservation('expected','full-categorical'),'expected');
 assert.equal(mapObservation('degraded','full-categorical'),'degraded');
 assert.equal(mapObservation('hazard','full-categorical'),'hazard');
 assert.equal(mapObservation('expected','coarse-hazard'),'nonhazard');
 assert.equal(mapObservation('degraded','coarse-hazard'),'nonhazard');
 assert.equal(mapObservation('hazard','coarse-hazard'),'hazard');
 assert.throws(()=>mapObservation('unknown','coarse-hazard'),/observation/);
 assert.throws(()=>mapObservation('hazard','unsupported'),/representation/);
});
