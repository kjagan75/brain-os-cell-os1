import test from "node:test";
import assert from "node:assert/strict";
import {FAMILIES,FOLD_COUNT,seedPartition,partitionIsDisjoint} from "../bench/phase-c7-2-1-seed-protocol.mjs";
test("all 24 folds have disjoint train, validation, calibration and untouched test seeds",()=>{
  for(let f=0;f<FAMILIES.length;f++) for(let k=0;k<FOLD_COUNT;k++){
    const p=seedPartition(f,k);
    assert.deepEqual(Object.fromEntries(Object.entries(p).map(([name,seeds])=>[name,seeds.length])),{train:4,validation:2,calibration:2,test:4});
    assert.equal(partitionIsDisjoint(p),true);
  }
});
test("seed IDs do not overlap across folds or mechanism families",()=>{
  const all=[];
  for(let f=0;f<FAMILIES.length;f++) for(let k=0;k<FOLD_COUNT;k++) all.push(...Object.values(seedPartition(f,k)).flat());
  assert.equal(all.length,new Set(all).size);
});
test("invalid fold and family indices are rejected",()=>{
  assert.throws(()=>seedPartition(-1,0),/family/);
  assert.throws(()=>seedPartition(0,FOLD_COUNT),/fold/);
});
