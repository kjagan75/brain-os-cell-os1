import test from "node:test";
import assert from "node:assert/strict";
import {StabilityConstrainedWorldModel} from "../src/stability-constrained-world-model.mjs";

function series(seed,delayed=true){
  let x=.1+(seed%7)*.01,prev=.08,pa=0;const rows=[];
  for(let i=0;i<100;i++){
    const action=[Math.sin(i*.17+seed)*.1];
    const y=(delayed?.55:.72)*x+(delayed?.32:.12)*prev+.15*action[0];
    rows.push({state:[x],action,previousState:[prev],previousAction:[pa],nextState:[y]});
    prev=x;pa=action[0];x=y;
  }
  return rows;
}
function fit(){
  const train=[1,2,3,4].flatMap(s=>series(s).slice(0,65));
  const validation=[5,6].flatMap(s=>[{regime:"inDomain",rows:series(s).slice(0,65)},{regime:"shifted",rows:series(s,true).slice(0,65)}]);
  const calibration=[7,8].flatMap(s=>[series(s).slice(0,65),series(s,true).slice(0,65)]);
  return new StabilityConstrainedWorldModel().fit({train,validation,calibration});
}
test("robust selection records horizon regret and stability margin",()=>{
  const model=fit(),d=model.selected.selectionDiagnostics;
  assert.deepEqual(Object.keys(model.selectedIdentityByHorizon).sort(),["1","2","4","8"]);
  assert.deepEqual(Object.keys(model.selectionDiagnosticsByHorizon).sort(),["1","2","4","8"]);
  for(const h of [1,2,4,8])assert.ok(Number.isFinite(model.selectionDiagnosticsByHorizon[h].validationRmse));
  assert.ok(Number.isFinite(d.weightedRmse));
  assert.ok(Number.isFinite(d.worstHorizonRegret));
  assert.ok(Number.isFinite(d.minStabilityMargin));
  assert.ok(Number.isFinite(d.robustScore));
  for(const h of [1,2,4,8])assert.ok(Number.isFinite(d.horizonRegret[h]));
});
test("validation exposes a finite stability margin at every horizon",()=>{
  const model=fit();
  for(const h of [1,2,4,8]){
    const v=model.selected.validation.byH[h];
    assert.ok(Number.isFinite(v.minStabilityMargin));
    assert.ok(Number.isFinite(v.meanStabilityMargin));
    assert.ok(v.minStabilityMargin<=v.meanStabilityMargin);
  }
});
test("risk calibration uses four sufficiently populated strata with monotone radii",()=>{
  const model=fit();
  assert.equal(model.riskCalibration.bins,4);
  assert.equal(model.riskCalibration.minBinCount,20);
  for(const h of [1,2,4,8]){
    const c=model.riskCalibration.horizons[h];
    assert.equal(c.binCounts.length,4);
    assert.equal(c.binCounts.reduce((a,b)=>a+b,0),c.calibrationCount);
    assert.ok(c.radii.every(Number.isFinite));
    for(let i=1;i<c.radii.length;i++)assert.ok(c.radii[i]>=c.radii[i-1]);
  }
});
