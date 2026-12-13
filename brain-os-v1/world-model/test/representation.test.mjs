import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRepresentationWorld, SENSOR_COUNT } from '../src/representation-world.mjs';
import { fitUnsupervisedPca, makeRandomProjection, MultiOutputLinear, reconstructionMse } from '../src/representation-learning.mjs';
test('unsupervised learner infers a compact representation without latent labels',()=>{
 const rows=generateRepresentationWorld({seed:88,steps:700}),pca=fitUnsupervisedPca(rows,{energy:.97,maxComponents:8});
 assert.ok(pca.componentCount>=2&&pca.componentCount<=5,`inferred dimension ${pca.componentCount}`);
 assert.ok(pca.explainedVariance>=.97);
 assert.ok(reconstructionMse(pca,rows)<.002);
 assert.equal(rows[0].x.length,SENSOR_COUNT);
});
test('learned representation reconstructs better than matched random projection',()=>{
 const rows=generateRepresentationWorld({seed:89,steps:700}),pca=fitUnsupervisedPca(rows,{energy:.97,maxComponents:8}),random=makeRandomProjection(SENSOR_COUNT,pca.componentCount,89,pca.mean);
 assert.ok(reconstructionMse(pca,rows)<reconstructionMse(random,rows)*.25);
});
test('readout learns from sensory experience and produces finite predictions',()=>{
 const rows=generateRepresentationWorld({seed:90,steps:500}),pca=fitUnsupervisedPca(rows),model=new MultiOutputLinear(pca.componentCount+3,SENSOR_COUNT).fit(rows,x=>pca.transform(x));
 const pred=model.predictRow(rows[10].x,rows[10].u,x=>pca.transform(x));
 assert.equal(pred.length,SENSOR_COUNT);assert.ok(pred.every(Number.isFinite));
});
