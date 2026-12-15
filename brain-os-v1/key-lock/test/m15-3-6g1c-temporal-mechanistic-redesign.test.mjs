import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runG1C} from '../src/m15-3-6g1c-temporal-mechanistic-redesign.mjs';

test('G.1C compares temporal mechanisms on paired untouched seed clusters',()=>{
 const path=join(tmpdir(),'m15-3-6g1c-test.json');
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
  assert.equal(saved.schema,'m15.3.6g1c-v1');
  assert.equal(Object.keys(r.results).length,5);
  for(const [name,result] of Object.entries(r.results)){
   assert.ok(result.validation.threshold>0,name);
   assert.equal(result.uncertainty.seedRows.length,64);
   for(const ci of Object.values(result.uncertainty.confidenceIntervals)){
    assert.equal(ci.replicates,2000);
    assert.equal(ci.clusters,64);
    assert.ok(ci.lower95<=ci.upper95);
   }
   assert.equal(result.confirmation.episodes,64*7*4);
   assert.ok(result.confirmation.preShiftFalseAlarmEpisodes<=result.confirmation.shiftEpisodes);
   assert.ok(result.confirmation.preShiftFalseAlarmEvents>=result.confirmation.preShiftFalseAlarmEpisodes);
  }
  assert.equal(Object.keys(r.pairedCandidateDifferences).length,10);
  assert.equal(r.selection.promotableCandidates.length,0);
 }finally{rmSync(path,{force:true});}
});
