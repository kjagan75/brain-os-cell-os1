import test from 'node:test';
import assert from 'node:assert/strict';
import { CALIBRATION_DESIGN, runCalibrationEvaluation, wilson } from '../src/m15-3-6g1e2-5-false-alarm-calibration.mjs';

test('Wilson intervals are valid and include the observed proportion',()=>{
 const x=wilson(5,20);assert.equal(x.estimate,.25);assert.ok(x.lower95<=.25&&x.upper95>=.25);
 assert.throws(()=>wilson(2,0),/counts/);
});
test('calibration and confirmation seeds are disjoint and avoid reserved final test',()=>{
 const a=new Set(CALIBRATION_DESIGN.calibrationSeeds);
 assert.ok(CALIBRATION_DESIGN.confirmationSeeds.every(s=>!a.has(s)));
 assert.ok([...a,...CALIBRATION_DESIGN.confirmationSeeds].every(s=>s<19501||s>19600));
});
test('event-level evaluation separates pre-onset alarms and never reports negative delay',()=>{
 const r=runCalibrationEvaluation();
 assert.equal(r.summary.confirmationStrata,980);
 assert.ok(r.confirmation.every(x=>x.promotable===false));
 assert.ok(r.confirmation.every(x=>x.meanDelay===null||x.meanDelay>=0));
 assert.ok(r.confirmation.every(x=>x.eventRecall.lower95<=x.eventRecall.upper95));
 assert.equal(r.design.reservedFinalTestSeedsAccessed,false);
 assert.equal(r.design.calibrationAndConfirmationDisjoint,true);
});
