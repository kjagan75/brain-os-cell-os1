import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, runFixedThresholdTieAblation } from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';
const thresholds={'standard-forward':0.9780057513570365,'standard-side':0.5756462732485114,'conveyor-forward':0.6314321610770639,'conveyor-side':0.5756462732485114};
function frozenReport(){return{schema:DESIGN.schema,design:{calibrationSeeds:[...DESIGN.calibrationSeeds],confirmationSeeds:[...DESIGN.confirmationSeeds],reservedFinalTestSeedsAccessed:false},calibration:Object.entries(thresholds).map(([context,threshold])=>({context,method:'fixed-nominal-control',threshold}))};}
test('ABL-01 holds thresholds, seeds and score function fixed while comparing paired comparators',()=>{
 const r=runFixedThresholdTieAblation(frozenReport());
 assert.equal(r.schema,'m15.3.6g1e2-5-4-abl01-v1');
 assert.equal(r.calibration.length,4);assert.equal(r.stationary.length,24);assert.equal(r.events.length,120);
 assert.equal(r.thresholdsChanged,false);assert.equal(r.scoreFunctionChanged,false);assert.equal(r.observationsPaired,true);
 assert.ok(r.calibration.every(x=>x.thresholdEqualsMaximumSupport&&x.strictlyAboveThresholdSupportCount===0));
 assert.ok(r.stationary.every(x=>x.strictGreater.falseAlarm.estimate===0));
 assert.ok(r.events.every(x=>x.strictGreater.recall.estimate===0));
 assert.ok(r.stationary.every(x=>x.greaterOrEqual.falseAlarm.estimate>0));
 assert.ok(r.events.every(x=>x.greaterOrEqual.recall.estimate>0));
 assert.equal(r.conclusion.strictGreaterEliminatesAllFixedDetectorAlarms,true);
 assert.equal(r.conclusion.promotionAuthorized,false);
});
test('ABL-01 rejects any threshold or seed partition not matching the frozen baseline',()=>{
 const bad=frozenReport();bad.calibration[0].threshold+=.001;
 assert.throws(()=>runFixedThresholdTieAblation(bad),/does not match frozen calibration/);
 const badSeeds=frozenReport();badSeeds.design.confirmationSeeds[0]+=1;
 assert.throws(()=>runFixedThresholdTieAblation(badSeeds),/confirmation seed partition mismatch/);
});
