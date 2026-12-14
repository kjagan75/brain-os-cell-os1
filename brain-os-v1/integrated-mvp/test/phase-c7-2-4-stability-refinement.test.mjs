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
test("C.7.2.4 selection score weights one-step accuracy and retains multi-horizon terms",()=>{
  const model=fit(),byH=model.selected.validation.byH;
  const expected=.4*byH[1].rmse+.25*byH[2].rmse+.2*byH[4].rmse+.15*byH[8].rmse;
  assert.ok(Math.abs(model.selected.validation.multiHorizonScore-expected)<1e-12);
  assert.equal(model.selected.validation.stable,true);
});
test("recursive growth contributes to rollout risk, not only action novelty",()=>{
  const model=fit(),start={state:[.1],action:[0],previousState:[.1],previousAction:[0]};
  const quiet={states:[[.1]],lastRow:start},growing={states:[[.5]],lastRow:start};
  assert.ok(model.risk(start,growing,0)>model.risk(start,quiet,0));
});
test("risk-conditioned intervals remain monotone and bounded after four-bin calibration",()=>{
  const model=fit();
  for(const h of [1,2,4,8]){
    const low=model.interval(h,0),mid=model.interval(h,1),high=model.interval(h,10);
    assert.ok(low>0);assert.ok(mid>=low);assert.ok(high>=mid);
    assert.ok(high<=model.riskCalibration.horizons[h].maxRadius);
    assert.equal(model.riskCalibration.horizons[h].calibrationCount>=20,true);
  }
});
