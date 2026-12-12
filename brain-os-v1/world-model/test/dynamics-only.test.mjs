import test from 'node:test';
import assert from 'node:assert/strict';
import {generateShiftedWorld} from '../src/shifted-representation-world.mjs';
import {runDynamicsOnlyBenchmark} from '../src/dynamics-only-benchmark.mjs';
test('dynamics-only world preserves sensor mapping but changes transition outcomes',()=>{const a=generateShiftedWorld({seed:12,steps:40,mappingSeed:101,regime:1}),b=generateShiftedWorld({seed:12,steps:40,mappingSeed:101,regime:2});assert.equal(a[0].x.length,16);assert.equal(b[0].x.length,16);assert.notDeepEqual(a.map(r=>r.y),b.map(r=>r.y))});
test('dynamics-only benchmark reports gate, adaptation and retention metrics',()=>{const r=runDynamicsOnlyBenchmark(2);assert.equal(r.perSeed.length,2);for(const n of [50,100,200,400])for(const k of ['dualOnB','dualOnA','persistentOnB','persistentOnA','refitOnB','refitOnA','meanGateA','meanGateB'])assert.ok(Number.isFinite(r.summary[k][n].mean))});
