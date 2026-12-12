import test from 'node:test';
import assert from 'node:assert/strict';
import { runE2E2 } from './e2e-2-representation-adaptation.mjs';

test('E2E-2 runner completes adaptation, held-out evaluation and exact SQLite recovery',()=>{
 const r=runE2E2({seeds:[4104]});
 assert.equal(r.results.length,1);
 assert.equal(r.results[0].adaptedAccuracy,1);
 assert.equal(r.results[0].restartMaxAbsDifference,0);
 assert.ok(r.results[0].noAdaptAccuracy<1);
 assert.equal(r.results[0].updates,400);
});
