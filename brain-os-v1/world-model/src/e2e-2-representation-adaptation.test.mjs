import test from 'node:test';
import assert from 'node:assert/strict';
import { runE2E2 } from './e2e-2-representation-adaptation.mjs';

test('E2E-2 runner completes the lifecycle and restores exact SQLite predictions',()=>{
 const r=runE2E2({seeds:[9001]});
 assert.equal(r.results.length,1);
 assert.ok(Number.isFinite(r.results[0].adaptedAccuracy));
 assert.equal(r.results[0].restartMaxAbsDifference,0);
 assert.ok(r.results[0].noAdaptAccuracy<1);
 assert.equal(r.results[0].updates,400);
});
