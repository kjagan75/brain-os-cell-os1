import test from 'node:test';
import assert from 'node:assert/strict';
import { runAblation } from '../src/ablation.mjs';
test('four-way ablation is deterministic and reports all variants',()=>{const a=runAblation({seeds:2,episodes:12}),b=runAblation({seeds:2,episodes:12});assert.deepEqual(a,b);assert.deepEqual(a.rows.map(x=>x.variant),['A','B','C','D']);assert.ok(a.rows.every(x=>Number.isFinite(x.meanHeldOutReward)&&x.heldOutOptimalRate>=0&&x.heldOutOptimalRate<=1))});
test('training and held-out position sets remain separate',()=>{const r=runAblation({seeds:1,episodes:4});assert.equal(r.trainingPositions,4);assert.equal(r.heldOutPositions,4)})