import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runG1E} from '../src/m15-3-6g1e-root-cause-redesign.mjs';

test('G.1E runs paired representation x temporal-model ablation with isolated partitions',()=>{
 const path=join(tmpdir(),'m15-3-6g1e-test.json');
 try{
  const r=runG1E({outputPath:path}),saved=JSON.parse(readFileSync(path,'utf8'));
  const all=[...r.design.trainSeeds,...r.design.validationSeeds,...r.design.confirmationSeeds];
  assert.equal(new Set(all).size,all.length);
  assert.equal(r.design.finalTest19501to19600Accessed,false);
  assert.equal(r.design.confirmationUsedForTuning,false);
  assert.equal(r.design.prototypesFitOnTrainingOnly,true);
  assert.equal(r.design.thresholdsSelectedOnValidationOnly,true);
  assert.equal(r.design.pairedTrajectories,true);
  assert.equal(r.factorial.candidateCount,8);
  assert.equal(Object.keys(r.results).length,8);
  assert.equal(Object.keys(r.pairedDetectionDifferences).length,28);
  assert.equal(saved.schema,'m15.3.6g1e-v1');
  for(const [name,v] of Object.entries(r.results)){
   assert.equal(v.confirmation.episodes,64*6*4,name);
   assert.equal(v.confirmation.segments,64*4*5,name);
   assert.equal(v.seedRows.length,64,name);
   assert.equal(v.promotable,false,name);
   for(const ci of Object.values(v.confidenceIntervals)){
    assert.equal(ci.replicates,2000);
    assert.equal(ci.clusters,64);
    assert.ok(ci.lower95<=ci.upper95);
   }
   for(const c of Object.values(v.confirmation.byContext)){
    assert.ok(c.stationaryRate>=0&&c.stationaryRate<=1);
    assert.ok(c.preShiftRate>=0&&c.preShiftRate<=1);
   }
  }
  assert.equal(r.selection.promotionAllowed,false);
 }finally{rmSync(path,{force:true});}
});
