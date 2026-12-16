import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, runScoreCeilingCalibrationIdentifiability } from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';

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
