import test from "node:test";
import assert from "node:assert/strict";
import {encodeRelationalObservation,relationalStateKey,RelationalObservationModel,restoreRelationalObservationModel} from "../src/relational-world-model.mjs";
const obs=(agent="agent",door="door",open=false)=>({
 entities:[{id:agent,type:"agent",attributes:{hasKey:false}},{id:"key",type:"key",attributes:{collected:false}},{id:door,type:"door",attributes:{open}}],
 relations:[{type:"near",from:agent,to:door},{type:"controls",from:"key",to:door}],
 constraints:[{type:"requires-key",subject:door,attributes:{satisfied:open}}],
 environment:{rule:"key-opens-door",phase:open?"open":"locked"}
});
test("relational encoding captures object relationships, constraints and changing state",()=>{
 const locked=encodeRelationalObservation(obs()),open=encodeRelationalObservation(obs("a","d",true));
 assert.equal(locked.entities.length,3);assert.equal(locked.relations.length,2);assert.equal(locked.constraints[0].type,"requires-key");
 assert.notDeepEqual(locked,open,"door and environment state changes must change representation");
});
test("entity identifiers do not become learned features",()=>{
 const a=obs("agent","door"),b={...obs("robot-7","gate-99"),relations:[{type:"near",from:"robot-7",to:"gate-99"},{type:"controls",from:"key",to:"gate-99"}],constraints:[{type:"requires-key",subject:"gate-99",attributes:{satisfied:false}}]};
 assert.equal(relationalStateKey(a),relationalStateKey(b));
});
test("observation model predicts only complete observed next states and requires validation",()=>{
 const model=new RelationalObservationModel(),before=obs(),after=obs("agent","door",true);
 model.learn(before,"unlock",after);
 assert.equal(model.predict(before,"unlock").supported,true);
 assert.equal(model.canUseForMultiStep(before,"unlock"),false);
 for(let i=0;i<3;i++)assert.equal(model.validate(before,"unlock",after,{evidenceId:"validation-"+i}).correct,true);
 assert.throws(()=>model.validate(before,"unlock",after,{evidenceId:"validation-0"}),/duplicate/);
 assert.equal(model.canUseForMultiStep(before,"unlock"),true);
});
test("incorrect observations prevent validation threshold and contradictory learning is rejected",()=>{
 const model=new RelationalObservationModel(),before=obs(),after=obs("agent","door",true);
 model.learn(before,"unlock",after);
 for(let i=0;i<4;i++)model.validate(before,"unlock",obs(),{evidenceId:"bad-validation-"+i});
 assert.equal(model.canUseForMultiStep(before,"unlock"),false);
 assert.throws(()=>model.learn(before,"unlock",obs()),/conflicting/);
});
test("frozen observation model rejects writes and persists validation exactly",()=>{
 const model=new RelationalObservationModel(),before=obs(),after=obs("agent","door",true);
 model.learn(before,"unlock",after);for(let i=0;i<3;i++)model.validate(before,"unlock",after,{evidenceId:"persist-"+i});
 const frozen=model.freeze(),restored=restoreRelationalObservationModel(frozen.snapshot());
 assert.deepEqual(restored.snapshot(),frozen.snapshot());
 assert.equal(restored.canUseForMultiStep(before,"unlock"),true);
 assert.throws(()=>restored.learn(before,"unlock",after),/frozen/);
});
test("malformed relations and duplicate entity identifiers are rejected",()=>{
 assert.throws(()=>encodeRelationalObservation({entities:[{id:"x",type:"thing"},{id:"x",type:"thing"}]}),/duplicate/);
 assert.throws(()=>encodeRelationalObservation({entities:[{id:"x",type:"thing"}],relations:[{type:"near",from:"x",to:"missing"}]}),/valid/);
});
