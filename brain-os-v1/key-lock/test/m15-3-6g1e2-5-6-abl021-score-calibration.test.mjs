import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, maxValue, runScoreCeilingCalibrationIdentifiability } from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';

function fixture(){
 return{schema:DESIGN.schema,design:{calibrationSeeds:[...DESIGN.calibrationSeeds],confirmationSeeds:[...DESIGN.confirmationSeeds],blindSeeds:[...DESIGN.blindSeeds],reservedFinalTestSeedsAccessed:false},calibration:DESIGN.contexts.map(context=>({context,method:'adaptive-dirichlet',threshold:0}))};
}
test('ABL-02.1 rejects altered confirmation seed partition',()=>{
 const r=fixture();r.design.confirmationSeeds[0]=r.design.calibrationSeeds[0];
 assert.throws(()=>runScoreCeilingCalibrationIdentifiability(r),/confirmation seed partition mismatch/);
});
test('ABL-02.1 requires exact frozen q95 calibration reproduction',()=>{
 assert.throws(()=>runScoreCeilingCalibrationIdentifiability(fixture()),/cannot reproduce frozen q95/);
});
test('ABL-02.1 frozen partition dimensions remain intact',()=>{
 assert.equal(DESIGN.calibrationSeeds.length,128);assert.equal(DESIGN.confirmationSeeds.length,64);assert.equal(DESIGN.blindSeeds.length,64);
});

test('large-array maximum handles one million values without argument spreading',()=>{
 const values=Array.from({length:1_000_000},(_,i)=>(i%997)-498);
 values[731_991]=10_000;
 assert.equal(maxValue(values),10_000);
});
test('large-array maximum preserves empty and NaN behavior',()=>{
 assert.equal(maxValue([]),-Infinity);
 assert.equal(Number.isNaN(maxValue([1,NaN,2])),true);
});
