import test from "node:test";
import assert from "node:assert/strict";
import {StabilityConstrainedWorldModel,restoreStabilityConstrainedWorldModel} from "../src/stability-constrained-world-model.mjs";

function series(seed,shift=false){
  let x=.16+(seed%5)*.01,previous=.11,previousAction=0;
  const rows=[];
  for(let i=0;i<120;i++){
    const action=[Math.sin(i*.13+seed)*.12];
    const next=(shift?.48:.55)*x+(shift?.48:.32)*previous+.22*action[0]+(Math.cos(i*.07+seed)*.002);
    rows.push({state:[x],action,previousState:[previous],previousAction:[previousAction],nextState:[next]});
    previous=x;previousAction=action[0];x=next;
  }
  return rows;
}
function fitModel(){
  const train=[1,2,3,4].flatMap(s=>series(s).slice(0,80));
  const validation=[5,6].flatMap(s=>[{regime:"inDomain",rows:series(s).slice(0,80)},{regime:"shifted",rows:series(s,true).slice(0,80)}]);
  const calibration=[7,8].flatMap(s=>[series(s).slice(0,80),series(s,true).slice(0,80)]);
  return new StabilityConstrainedWorldModel().fit({train,validation,calibration});
}
test("restoring frozen C.7.2.5 parameters preserves selected predictions and calibration exactly",()=>{
  const fitted=fitModel(),frozen=structuredClone(fitted.frozen),restored=restoreStabilityConstrainedWorldModel(frozen);
  assert.deepEqual(restored.frozen,frozen);
  const row=series(21)[30];
  for(const h of [1,2,4,8]){
    assert.deepEqual(restored.predictForHorizon(h,row),fitted.predictForHorizon(h,row));
    assert.equal(restored.interval(h,.17),fitted.interval(h,.17));
    assert.deepEqual(restored.baselineModels.current(row),fitted.baselineModels.current(row));
    assert.deepEqual(restored.baselineModels.temporal(row),fitted.baselineModels.temporal(row));
    assert.deepEqual(restored.baselineModels.ensemble(row),fitted.baselineModels.ensemble(row));
  }
  assert.equal(restored.riskCalibration.coverage,.92);
  assert.equal(restored.riskCalibration.bins,4);
});
test("frozen artifact contains all four horizon choices and calibration radii",()=>{
  const model=fitModel();
  assert.deepEqual(Object.keys(model.frozen.selectedByHorizon).sort(),["1","2","4","8"]);
  assert.deepEqual(Object.keys(model.frozen.riskCalibration.horizons).sort(),["1","2","4","8"]);
  for(const h of [1,2,4,8]){
    const c=model.frozen.riskCalibration.horizons[h];
    assert.equal(c.radii.length,4);
    assert.ok(c.radii.every(Number.isFinite));
    assert.ok(c.radii.every((v,i)=>i===0||v>=c.radii[i-1]));
  }
});
