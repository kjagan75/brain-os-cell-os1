import test from "node:test";
import assert from "node:assert/strict";
import {StabilityConstrainedWorldModel} from "../src/stability-constrained-world-model.mjs";
function series(seed,shift=false){
 let x=.18+(seed%7)*.01,previous=.12,previousAction=0;const rows=[];
 for(let i=0;i<100;i++){const action=[Math.sin(i*.17+seed)*.1];const next=(shift?.42:.55)*x+(shift?.38:.22)*previous+.2*action[0]+(x>(shift?.35:.5)?.08:0);rows.push({state:[x],action,previousState:[previous],previousAction:[previousAction],nextState:[next]});previous=x;previousAction=action[0];x=next;}return rows;
}
function data(policy){const train=[1,2,3,4].flatMap(s=>series(s).slice(0,70)),validation=[5,6].flatMap(s=>[{regime:"inDomain",rows:series(s).slice(0,70)},{regime:"shifted",rows:series(s,true).slice(0,70)}]),calibration=[7,8].flatMap(s=>[series(s).slice(0,70),series(s,true).slice(0,70)]);return new StabilityConstrainedWorldModel({selectionPolicy:policy}).fit({train,validation,calibration});}
test("all-candidate robust selector exposes every eligible candidate and preserves the candidate pool",()=>{
 const legacy=data("legacy"),robust=data("all-candidate-robust");
 assert.equal(legacy.candidates.length,robust.candidates.length);
 assert.equal(robust.selectionPolicy,"all-candidate-robust");
 assert.deepEqual(robust.candidates.map(c=>[c.kind,c.lambda]),legacy.candidates.map(c=>[c.kind,c.lambda]));
 for(const h of [1,2,4,8]){
  const id=robust.selectedIdentityByHorizon[h];
  assert.ok(robust.candidates.some(c=>c.kind===id.kind&&c.lambda===id.lambda)||id.kind==="ensemble");
  const row=series(31)[30],r=robust.rolloutCandidateForHorizon(0,h,row,[row.action]);
  assert.equal(r.stable,true);
  assert.ok(robust.selectionDiagnosticsByHorizon[h].validationRmse>=0);
 }
});
test("legacy policy remains the default and its frozen representation is unchanged",()=>{
 const implicit=data(undefined),explicit=data("legacy");
 assert.equal(implicit.selectionPolicy,"legacy");
 assert.deepEqual(implicit.frozen,explicit.frozen);
});
