import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, transition, makeSplits, runBaselineBenchmark } from '../src/world.mjs';
test('world generation is deterministic and bounded',()=>{const a=generateWorld({seed:4,steps:50}),b=generateWorld({seed:4,steps:50});assert.deepEqual(a,b);assert.ok(a.every(r=>Math.abs(r.x)<=1&&Math.abs(r.u)<=1&&Math.abs(r.y)<=1))});
test('hidden regimes produce different dynamics',()=>{assert.notEqual(transition(.7,.3,1,0),transition(.7,.3,2,0))});
test('splits are separately seeded and switch regime',()=>{const s=makeSplits();assert.notDeepEqual(s.train.slice(0,10),s.heldOut.slice(0,10));assert.notEqual(s.train[0].y,s.switched[0].y)});
test('baseline benchmark returns finite held-out metrics',()=>{const r=runBaselineBenchmark();assert.equal(r.models.length,3);assert.ok(r.models.every(m=>Number.isFinite(m.heldOut.mae)&&m.learningCurve.length===6))})