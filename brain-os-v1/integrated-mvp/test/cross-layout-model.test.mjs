import test from "node:test";
import assert from "node:assert/strict";
import {encodeRelationalState,SharedTransitionModel,restoreSharedTransitionModel} from "../src/cross-layout-model.mjs";

const observation = ({worldId="layout-a",x=2,y=3,hasKey=false,goal=[6,3],keyVisible=true}={}) => ({
  worldId,worldSeed:123456,position:[x,y],hasKey,goal,
  visible:[
    {x,y,type:"floor"},
    {x,y:y-1,type:"wall"},
    {x:x+1,y,type:keyVisible?"key":"floor"},
    {x,y:y+1,type:"floor"},
    {x:x-1,y,type:"wall"}
  ]
});

test("relational state encoding excludes absolute coordinates, seed and layout identity",()=>{
  const a=encodeRelationalState(observation());
  const b=encodeRelationalState(observation({worldId:"layout-b",x:12,y:9,goal:[16,9]}));
  assert.deepEqual(a,b);
});

test("action-conditioned experience is shared across translated layouts",()=>{
  const model=new SharedTransitionModel();
  const a=observation(),afterA={...a,position:[3,3],hasKey:false};
  model.learn(a,"right",afterA);
  const b=observation({worldId:"different-layout",x:10,y:4,goal:[14,4]});
  const prediction=model.predict(b,"right");
  assert.equal(prediction.supported,true);
  assert.deepEqual(prediction.outcome,{relativeDelta:[1,0],hasKey:false,done:false});
  assert.equal(prediction.count,1);
});

test("frozen shared model rejects writes and round-trips deterministically",()=>{
  const model=new SharedTransitionModel();
  const before=observation(),after={...before,position:[3,3]};
  model.learn(before,"right",after);
  const frozen=model.freeze(),snapshot=frozen.snapshot();
  const restored=restoreSharedTransitionModel(snapshot);
  assert.equal(restored.frozen,true);
  assert.deepEqual(restored.snapshot(),snapshot);
  assert.deepEqual(restored.predict(before,"right"),frozen.predict(before,"right"));
  assert.throws(()=>restored.learn(before,"right",after),/frozen/);
});

test("same relational state/action cannot silently accumulate contradictory outcomes",()=>{
  const model=new SharedTransitionModel(),before=observation();
  model.learn(before,"right",{...before,position:[3,3]});
  assert.throws(()=>model.learn(before,"right",{...before,position:[2,3]}),/conflicting relational transition/);
});
