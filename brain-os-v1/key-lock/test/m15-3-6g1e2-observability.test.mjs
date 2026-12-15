import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runG1E2} from '../src/m15-3-6g1e2-observability.mjs';

test('G.1E.2 separates observation limits, representation loss and detector performance',()=>{
 const path=join(tmpdir(),'m15-3-6g1e2-test.json');
 try{
  const r=runG1E2({outputPath:path}),saved=JSON.parse(readFileSync(path,'utf8'));
  assert.equal(saved.schema,'m15.3.6g1e2-v1');
  assert.equal(r.observability && Object.keys(r.observability).length,20);
  assert.equal(r.design.trainSeeds.length,24);\n  assert.equal(r.design.trainingSeedsUsed,false);\n  assert.equal(r.design.trainingOmittedBecauseDistributionsAreKnown,true);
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
   assert.ok(v.confirmation.stationaryFalseAlarm>=0&&v.confirmation.stationaryFalseAlarm<=1);\n   assert.equal(v.confirmationSeedRows.length,64);\n   for(const ci of Object.values(v.confidenceIntervals)){\n    assert.equal(ci.replicates,2000);\n    assert.equal(ci.clusters,64);\n    assert.equal(ci.unit,'seed-cluster');\n    if(ci.point!==null) assert.ok(ci.lower95<=ci.upper95);\n   }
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
