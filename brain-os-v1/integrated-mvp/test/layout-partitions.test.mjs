import test from "node:test";
import assert from "node:assert/strict";
import {createDisjointLayoutPartitions} from "../src/layout-partitions.mjs";

test("cross-layout partitions contain 100/30/50 unique pairwise-disjoint signatures",()=>{
 const p=createDisjointLayoutPartitions();
 assert.equal(p.training.length,100);
 assert.equal(p.validation.length,30);
 assert.equal(p.test.length,50);
 assert.ok(p.test.every(x=>x.seed>=5000),"confirmatory test partition must use fresh 5000-series seeds");
 const all=[...p.training,...p.validation,...p.test].map(x=>x.signature);
 assert.equal(new Set(all).size,180);
});
