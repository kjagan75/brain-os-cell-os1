import test from 'node:test';import assert from 'node:assert/strict';
import {generateRepresentationWorld,SENSOR_COUNT} from '../src/representation-world.mjs';
import {IncrementalPca} from '../src/incremental-representation.mjs';
import {reconstructionMse} from '../src/representation-learning.mjs';
test('incremental PCA updates from sequential sensory observations only',()=>{const rows=generateRepresentationWorld({seed:711,steps:700}),model=new IncrementalPca(SENSOR_COUNT,{seed:711}).fit(rows);assert.equal(model.count,700);assert.ok(model.componentCount>=2&&model.componentCount<=5,`dimension ${model.componentCount}`);assert.ok(model.explainedVariance>=.90);assert.ok(model.transform(rows[0].x).every(Number.isFinite))});
test('incremental representation reconstructs held-out sensory input',()=>{const train=generateRepresentationWorld({seed:712,steps:700}),testRows=generateRepresentationWorld({seed:713,steps:250}),model=new IncrementalPca(SENSOR_COUNT,{seed:712}).fit(train);assert.ok(reconstructionMse(model,testRows)<.01)});
test('online representation rejects mismatched sensor dimensions',()=>{const model=new IncrementalPca(SENSOR_COUNT);assert.throws(()=>model.update([1,2,3]),/dimension mismatch/)});
