import { generateRepresentationWorld, SENSOR_COUNT } from './representation-world.mjs';
import { fitUnsupervisedPca, makeRandomProjection, MultiOutputLinear, reconstructionMse, evaluateRepresentationPredictor } from './representation-learning.mjs';
function summarize(values){const mean=values.reduce((a,b)=>a+b,0)/values.length,sd=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/(values.length-1));return {mean,sd,ci95:[mean-1.96*sd/Math.sqrt(values.length),mean+1.96*sd/Math.sqrt(values.length)]}}
export function runRepresentationBenchmark(seedCount=20){
 const perSeed=[];
 for(let seed=1;seed<=seedCount;seed++){
  const train=generateRepresentationWorld({seed:seed*31+7,steps:700}),test=generateRepresentationWorld({seed:seed*31+19,steps:250});
  const pca=fitUnsupervisedPca(train,{energy:.97,maxComponents:8}),random=makeRandomProjection(SENSOR_COUNT,pca.componentCount,seed*997,pca.mean);
  const variants={
   raw:new MultiOutputLinear(SENSOR_COUNT+3,SENSOR_COUNT).fit(train,(x)=>x),
   pca:new MultiOutputLinear(pca.componentCount+3,SENSOR_COUNT).fit(train,x=>pca.transform(x)),
   random:new MultiOutputLinear(random.componentCount+3,SENSOR_COUNT).fit(train,x=>random.transform(x))
  };
  const row={seed,discoveredComponents:pca.componentCount,explainedVariance:pca.explainedVariance,reconstruction:{pca:reconstructionMse(pca,test),random:reconstructionMse(random,test)},prediction:{}};
  for(const [name,model] of Object.entries(variants)){
    const fn=name==='pca'?x=>pca.transform(x):name==='random'?x=>random.transform(x):x=>x;
    row.prediction[name]=evaluateRepresentationPredictor(model,fn,test);
  }
  row.parameters={raw:variants.raw.parameterCount,pca:variants.pca.parameterCount,random:variants.random.parameterCount};
  perSeed.push(row);
 }
 const result={experiment:'unsupervised discovery of a low-dimensional representation from mixed noisy sensory streams',seeds:seedCount,observations:SENSOR_COUNT,trainingTransitions:700,heldOutTransitions:250,selection:'PCA component count selected from training observations only by 97% explained-variance threshold, capped at 8; no latent dimension supplied to learner',models:['raw sensor linear predictor','unsupervised PCA representation + linear readout','random projection with matched representation dimension + linear readout'],aggregates:{},perSeed};
 for(const name of ['raw','pca','random'])result.aggregates[name]={mae:summarize(perSeed.map(r=>r.prediction[name].mae)),rmse:summarize(perSeed.map(r=>r.prediction[name].rmse)),parameters:summarize(perSeed.map(r=>r.parameters[name]))};
 result.aggregates.representation={components:summarize(perSeed.map(r=>r.discoveredComponents)),explainedVariance:summarize(perSeed.map(r=>r.explainedVariance)),pcaReconstructionMse:summarize(perSeed.map(r=>r.reconstruction.pca)),randomReconstructionMse:summarize(perSeed.map(r=>r.reconstruction.random))};
 return result;
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runRepresentationBenchmark(Number(process.env.SEEDS||20)),null,2));
