import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runG1E} from '../src/m15-3-6g1e-root-cause-redesign.mjs';

test('G.1E.1 aligns delay point estimates and seed-cluster bootstrap estimands',()=>{
 const path=join(tmpdir(),'m15-3-6g1e1-test.json');
 try{
  const r=runG1E({outputPath:path}),saved=JSON.parse(readFileSync(path,'utf8'));
  assert.equal(saved.schema,'m15.3.6g1e-v1');\n  const extension=saved.extensions?.['m15.3.6g1e1-v1'];\n  assert.ok(extension,'versioned G.1E.1 extension is present');\n  assert.equal(extension.compatibility.baseSchemaPreserved,true);
  assert.equal(r.design.finalTest19501to19600Accessed,false);
  assert.equal(r.design.confirmationUsedForTuning,false);
  for(const [name,v] of Object.entries(r.results)){
   const ci=extension.results[name].confidenceIntervals;
   for(const k of ['detection','delay','missPenalizedDelay','stationaryFA','preShiftFA','recurrence']){
    if(k==='delay'&&v.confirmation.hits===0) assert.equal(ci[k].point,null,name+' undefined conditional delay'); else assert.ok(Number.isFinite(ci[k].point),name+' '+k+' point');
    assert.ok(ci[k].lower95<=ci[k].upper95,name+' '+k+' interval ordering');
    assert.equal(ci[k].replicates,2000);
    assert.equal(ci[k].clusters,64);
    assert.equal(ci[k].unit,'seed-cluster');
   }
   assert.equal(ci.delay.point,extension.results[name].confirmationEstimands.conditionalDetectionDelay);
   assert.equal(ci.missPenalizedDelay.point,extension.results[name].confirmationEstimands.missPenalizedRestrictedDelay);
   assert.ok(v.confirmation.hits<=v.confirmation.segments);
   assert.equal(extension.results[name].seedRows.length,64);
   for(const s of Object.values(ci.byScenario)){
    for(const k of ['detection','delay','missPenalizedDelay']){
     assert.ok(s[k].lower95<=s[k].upper95);
    }
   }
   for(const c of Object.values(ci.byContext)){
    assert.ok(c.detection.lower95<=c.detection.upper95);
   }
   assert.equal(v.promotable,false);
  }
  assert.equal(r.selection.promotionAllowed,false);
 }finally{rmSync(path,{force:true});}
});
