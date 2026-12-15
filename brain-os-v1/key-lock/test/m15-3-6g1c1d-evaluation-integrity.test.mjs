import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runG1C} from '../src/m15-3-6g1c1d-evaluation-integrity.mjs';

test('G.1C.1D separates adverse and beneficial outcomes and guards every context',()=>{
 const path=join(tmpdir(),'m15-3-6g1c1d-test.json');
 try{
  const r=runG1C({outputPath:path}),saved=JSON.parse(readFileSync(path,'utf8'));
  const all=[...r.design.trainSeeds,...r.design.validationSeeds,...r.design.confirmationSeeds];
  assert.equal(new Set(all).size,all.length);
  assert.equal(r.design.finalTest19501to19600Accessed,false);
  assert.equal(r.design.confirmationUsedForTuning,false);
  assert.equal(r.design.prototypesFitOnTrainingOnly,true);
  assert.equal(r.design.thresholdsSelectedOnValidationOnly,true);
  assert.equal(r.design.pairedConfirmationEpisodes,true);
  assert.equal(r.plannerIntegration,false);
  assert.equal(saved.schema,'m15.3.6g1c1d-v1');
  assert.equal(r.milestone,'M15.3.6G.1C.1D');
  assert.equal(Object.keys(r.results).length,5);
  for(const [name,v] of Object.entries(r.results)){
   const m=v.confirmation,ci=v.uncertainty.confidenceIntervals;
   assert.equal(m.episodes,64*7*4,name);
   assert.equal(m.adverseEpisodes,64*5*4,name);
   assert.equal(m.stationaryEpisodes,64*4,name);
   assert.equal(m.adverseSegments,64*4*6,name);
   assert.equal(m.beneficialEpisodes,64*4,name);
   assert.equal(m.byScenario['abrupt-beneficial'].segments,1);
   assert.equal(m.byScenario['stationary'].detectionRate,null);
   assert.equal(Object.keys(m.byContext).length,4);
   assert.equal(Object.keys(ci.contexts).length,4);
   assert.equal(Object.keys(ci.regimes).length,5);
   assert.equal(v.uncertainty.seedRows.length,64);
   for(const x of Object.values(ci)){
    if(x&&typeof x==='object'&&'replicates'in x){
     assert.equal(x.replicates,2000);
     assert.equal(x.clusters,64);
     assert.ok(x.lower95<=x.upper95);
    }
   }
   for(const c of Object.values(m.byContext)){
    assert.ok(c.stationaryFalseAlarmRate>=0&&c.stationaryFalseAlarmRate<=1);
    assert.ok(c.preShiftFalseAlarmRate>=0&&c.preShiftFalseAlarmRate<=1);
   }
   assert.ok(m.preShiftFalseAlarmEpisodes<=m.adverseEpisodes);
   assert.ok(m.preShiftFalseAlarmEvents>=m.preShiftFalseAlarmEpisodes);
   assert.equal(v.acceptance.promotionAllowed,false);
   if(v.validation.validationFeasible){
    for(const c of Object.values(v.validation.validationMetrics.byContext)){
     assert.ok(c.stationaryFalseAlarmRate<=.05);
     assert.ok(c.preShiftFalseAlarmRate<=.05);
    }
   }
  }
  assert.equal(Object.keys(r.pairedCandidateDifferences).length,10);
  for(const p of Object.values(r.pairedCandidateDifferences)){
   assert.equal(p.confidenceIntervals.detection.clusters,64);
   assert.equal(p.confidenceIntervals.detection.replicates,2000);
  }
  assert.equal(r.selection.promotableCandidates.length,0);
 }finally{rmSync(path,{force:true});}
});
