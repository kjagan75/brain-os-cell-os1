import test from 'node:test';
import assert from 'node:assert/strict';
import {generateShiftedWorld} from '../src/shifted-representation-world.mjs';
import {IncrementalPca} from '../src/incremental-representation.mjs';
import {MultiOutputLinear} from '../src/representation-learning.mjs';
import {PersistentRepresentationPredictor} from '../src/persistent-representation-predictor.mjs';
import {runPersistentShiftBenchmark} from '../src/persistent-shift-benchmark.mjs';
test('persistent learner updates representation and readout without retaining rows or resetting',()=>{
 const rows=generateShiftedWorld({seed:8,steps:80,mappingSeed:101,regime:1});
 const pca=new IncrementalPca(16).fit(rows),readout=new MultiOutputLinear(pca.componentCount+3,16).fit(rows,x=>pca.transform(x));
 const learner=new PersistentRepresentationPredictor(pca,readout),before=JSON.stringify(learner.components);
 for(const row of rows.slice(0,20))learner.update(row);
 assert.equal(learner.updates,20);assert.equal(learner.retainedObservationCount,0);
 assert.notEqual(JSON.stringify(learner.components),before);
 assert.ok(learner.predictRow(rows[21].x,rows[21].u).every(Number.isFinite));
});
test('persistent benchmark compares frozen, checkpoint refit and persistent models',()=>{
 const r=runPersistentShiftBenchmark(2);assert.equal(r.perSeed.length,2);
 for(const n of [50,100,200,400])for(const key of ['persistentOnB','persistentOnA','refitOnB','refitOnA'])assert.ok(Number.isFinite(r.summary[key][n].mean));
});
