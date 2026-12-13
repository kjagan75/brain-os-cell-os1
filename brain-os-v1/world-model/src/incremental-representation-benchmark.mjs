import {generateRepresentationWorld,SENSOR_COUNT} from './representation-world.mjs';
import {fitUnsupervisedPca,makeRandomProjection,MultiOutputLinear,reconstructionMse,evaluateRepresentationPredictor} from './representation-learning.mjs';
import {IncrementalPca} from './incremental-representation.mjs';
function summary(a){const m=a.reduce((s,v)=>s+v,0)/a.length,sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1));return {mean:m,ci95:[m-1.96*sd/Math.sqrt(a.length),m+1.96*sd/Math.sqrt(a.length)]}}
export function runIncrementalBenchmark(seedCount=20){const perSeed=[];for(let seed=1;seed<=seedCount;seed++){
 const train=generateRepresentationWorld({seed:seed*31+7,steps:700}),test=generateRepresentationWorld({seed:seed*31+19,steps:250});
 const online=new IncrementalPca(SENSOR_COUNT,{maxComponents:8,energy:.97}).fit(train),batch=fitUnsupervisedPca(train,{energy:.97,maxComponents:8});
 const random=makeRandomProjection(SENSOR_COUNT,batch.componentCount,seed*997,batch.mean);
 const models={
  raw:new MultiOutputLinear(SENSOR_COUNT+3,SENSOR_COUNT).fit(train,x=>x),
  batch:new MultiOutputLinear(batch.componentCount+3,SENSOR_COUNT).fit(train,x=>batch.transform(x)),
  incremental:new MultiOutputLinear(online.componentCount+3,SENSOR_COUNT).fit(train,x=>online.transform(x)),
  random:new MultiOutputLinear(random.componentCount+3,SENSOR_COUNT).fit(train,x=>random.transform(x))
 };
 const feature={raw:x=>x,batch:x=>batch.transform(x),incremental:x=>online.transform(x),random:x=>random.transform(x)};
 const row={seed,incremental:{components:online.componentCount,explainedVariance:online.explainedVariance,reconstructionMse:reconstructionMse(online,test)},batch:{components:batch.componentCount,explainedVariance:batch.explainedVariance,reconstructionMse:reconstructionMse(batch,test)},randomReconstructionMse:reconstructionMse(random,test),prediction:{},parameters:{},updates:online.count,retainedTrainingRows:online.retainedObservationCount};
 for(const name of Object.keys(models)){row.prediction[name]=evaluateRepresentationPredictor(models[name],feature[name],test);row.parameters[name]=models[name].parameterCount}
 perSeed.push(row)
 }
 const result={experiment:'single-pass streaming covariance representation discovery with linear readout',seeds:seedCount,trainingTransitions:700,heldOutTransitions:250,learnerAccess:'one sequential pass over training x observations; fixed-size online mean and covariance only; no retained observation dataset, latent state, mixing matrix, labels or held-out observations; readout is trained only after representation is frozen',models:['raw sensor linear','batch PCA + linear readout (reference upper baseline)','streaming covariance PCA + linear readout','matched random projection + linear readout'],aggregates:{},perSeed};
 for(const n of ['raw','batch','incremental','random'])result.aggregates[n]={mae:summary(perSeed.map(r=>r.prediction[n].mae)),rmse:summary(perSeed.map(r=>r.prediction[n].rmse)),parameters:summary(perSeed.map(r=>r.parameters[n]))};
 result.aggregates.representation={incrementalComponents:summary(perSeed.map(r=>r.incremental.components)),incrementalExplainedVariance:summary(perSeed.map(r=>r.incremental.explainedVariance)),incrementalReconstructionMse:summary(perSeed.map(r=>r.incremental.reconstructionMse)),batchReconstructionMse:summary(perSeed.map(r=>r.batch.reconstructionMse)),randomReconstructionMse:summary(perSeed.map(r=>r.randomReconstructionMse)),retainedTrainingRows:summary(perSeed.map(r=>r.retainedTrainingRows))};
 return result}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runIncrementalBenchmark(Number(process.env.SEEDS||20)),null,2));
