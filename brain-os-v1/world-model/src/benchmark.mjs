import { generateWorld, transition, evaluate, OnlineRegressor } from './world.mjs';
import { EhnWorldPredictor } from './ehn-predictor.mjs';

function splits(seed){
  return {
    train:generateWorld({seed:seed*101+11,steps:500,regime:1}),
    heldOut:generateWorld({seed:seed*101+29,steps:200,regime:1}),
    intervention:generateWorld({seed:seed*101+47,steps:200,regime:1,noise:0}).filter((_,i)=>i%2===0).map((r,i)=>({...r,u:i%2?1:-1,y:transition(r.x,i%2?1:-1,1,0)})),
    switched:generateWorld({seed:seed*101+71,steps:200,regime:2})
  };
}
function train(model,rows){for(const row of rows)model.learn(row);return model}
function summarize(values){
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  const sd=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/(values.length-1));
  return {mean,sd,ci95:[mean-1.96*sd/Math.sqrt(values.length),mean+1.96*sd/Math.sqrt(values.length)]};
}
export function runFullBenchmark(seedCount=20){
  const variants=['persistence','linear','polynomial','ehn-dynamic','ehn-stateless'];
  const perSeed=[],times=[],heap=[];
  for(let seed=1;seed<=seedCount;seed++){
    const s=splits(seed),models={};
    const start=process.hrtime.bigint(),mem0=process.memoryUsage().heapUsed;
    models.persistence={predict:x=>x};
    for(const kind of ['linear','polynomial'])models[kind]=train(new OnlineRegressor(kind),s.train);
    for(const [name,dynamics] of [['ehn-dynamic',true],['ehn-stateless',false]])
      models[name]=train(new EhnWorldPredictor({dynamics}),s.train);
    const row={seed,metrics:{}};
    for(const name of variants){
      const m=models[name],predict=(x,u)=>m.predict(x,u);
      row.metrics[name]={
        heldOut:evaluate(predict,s.heldOut),
        intervention:evaluate(predict,s.intervention),
        regime2BeforeAdaptation:evaluate(predict,s.switched.slice(0,100))
      };
      if(name==='ehn-dynamic'||name==='ehn-stateless'){
        for(const r of s.switched.slice(0,100))m.learn(r);
        row.metrics[name].regime2AfterAdaptation=evaluate(predict,s.switched.slice(100));
        row.metrics[name].retentionAfterAdaptation=evaluate(predict,s.heldOut);
      }
    }
    times.push(Number(process.hrtime.bigint()-start)/1e6);
    heap.push(Math.max(0,process.memoryUsage().heapUsed-mem0));
    row.runtimeMs=times.at(-1);row.heapDeltaBytes=heap.at(-1);
    row.ehnParameterCount=models['ehn-dynamic'].parameterCount;
    perSeed.push(row);
  }
  const metrics={};
  for(const name of variants)for(const test of ['heldOut','intervention','regime2BeforeAdaptation',...(name.startsWith('ehn-')?['regime2AfterAdaptation','retentionAfterAdaptation']:[])]){
    const vals=perSeed.map(r=>r.metrics[name][test].mae);
    metrics[name]??={};metrics[name][test]=summarize(vals);
  }
  return {seeds:seedCount,world:'two hidden nonlinear regimes; observations contain x, action u and next x only',variants,metrics,resource:{runtimeMs:summarize(times),heapDeltaBytes:summarize(heap),ehnParameters:perSeed[0].ehnParameterCount},perSeed};
}
if(import.meta.url===`file://${process.argv[1]}`){
  const result=runFullBenchmark(Number(process.env.SEEDS||20));
  console.log(JSON.stringify(result,null,2));
}
