import test from 'node:test';
import assert from 'node:assert/strict';
import { runE2E2 } from './e2e-2-representation-adaptation.mjs';

test('E2E-2 adapts to a changed sensor-channel mapping and survives restart',()=>{
 const r=runE2E2({seeds:[4101,4102,4103]});
 assert.equal(r.results.length,3);
 assert.ok(r.results.every(x=>x.adaptedAccuracy===1));
 assert.ok(r.results.every(x=>x.restartMaxAbsDifference===0));
 assert.ok(r.results.every(x=>x.noAdaptAccuracy<1));
});
