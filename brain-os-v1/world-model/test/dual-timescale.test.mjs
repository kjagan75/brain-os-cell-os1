import test from 'node:test';
import assert from 'node:assert/strict';
import {generateShiftedWorld} from '../src/shifted-representation-world.mjs';
import {IncrementalPca} from '../src/incremental-representation.mjs';
import {MultiOutputLinear} from '../src/representation-learning.mjs';
import {DualTimescalePredictor} from '../src/dual-timescale-predictor.mjs';
import {runDualTimescaleBenchmark} from '../src/dual-timescale-benchmark.mjs';
test('slow pathway stays fixed while fast pathway updates without storing rows',()=>{const rows=generateShiftedWorld({seed:9,steps:120,mappingSeed:101,regime:1});const pca=new IncrementalPca(16).fit(rows),readout=new MultiOutputLinear(pca.componentCount+3,16).fit(rows,x=>pca.transform(x));const learner=new DualTimescalePredictor({slowPca:pca,slowReadout:readout,noveltyThreshold:.01});const slow=JSON.stringify({mean:learner.slowMean,components:learner.slowComponents,weights:learner.slowReadout.weights}),fast=JSON.stringify(learner.fastWeights);for(const row of rows.slice(0,30))learner.update(row);assert.equal(JSON.stringify({mean:learner.slowMean,components:learner.slowComponents,weights:learner.slowReadout.weights}),slow);assert.notEqual(JSON.stringify(learner.fastWeights),fast);assert.equal(learner.retainedObservationCount,0);assert.equal(learner.updates,30);assert.ok(learner.predictRow(rows[31].x,rows[31].u).every(Number.isFinite))});
test('dual-timescale benchmark reports adaptation, retention and gate diagnostics',()=>{const r=runDualTimescaleBenchmark(2);assert.equal(r.perSeed.length,2);for(const n of [50,100,200,400])for(const k of ['dualOnB','dualOnA','refitOnB','refitOnA','meanGateA','meanGateB'])assert.ok(Number.isFinite(r.summary[k][n].mean))});
