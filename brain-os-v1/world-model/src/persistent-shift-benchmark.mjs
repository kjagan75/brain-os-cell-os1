import {generateShiftedWorld} from './shifted-representation-world.mjs';
import {SENSOR_COUNT} from './representation-world.mjs';
import {IncrementalPca} from './incremental-representation.mjs';
import {MultiOutputLinear,evaluateRepresentationPredictor} from './representation-learning.mjs';
import {PersistentRepresentationPredictor} from './persistent-representation-predictor.mjs';
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const ci=a=>{const m=mean(a),sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1));return {mean:m,ci95:[m-1.96*sd/Math.sqrt(a.length),m+1.96*sd/Math.sqrt(a.length)]}};
function fit(rows){const pca=new IncrementalPca(SENSOR_COUNT,{energy:.97,maxComponents:8}).fit(rows);const model=new MultiOutputLinear(pca.componentCount+3,SENSOR_COUNT).fit(rows,x=>pca.transform(x));return {pca,model,feature:x=>pca.transform(x)}}
function evaluate(f,rows){return evaluateRepresentationPredictor(f.model,f.feature,rows)}
export function runPersistentShiftBenchmark(seedCount=20){
 const perSeed=[];
 for(let seed=1;seed<=seedCount;seed++){
  const a=generateShiftedWorld({seed:seed*11+1,steps:700,mappingSeed:101,regime:1});
  const aTest=generateShiftedWorld({seed:seed*11+2,steps:250,mappingSeed:101,regime:1});
  const b=generateShiftedWorld({seed:seed*11+3,steps:400,mappingSeed:707,regime:2});
  const bTest=generateShiftedWorld({seed:seed*11+4,steps:250,mappingSeed:707,regime:2});
  const original=fit(a),persistent=new PersistentRepresentationPredictor(original.pca,original.model);
  const record={seed,originalOnA:evaluate(original,aTest),frozenOnB:evaluate(original,bTest),checkpoints:{}};
  for(let i=0;i<b.length;i++){
   persistent.update(b[i]);
   const n=i+1;
   if([50,100,200,400].includes(n)){
    const refit=fit(b.slice(0,n));
    record.checkpoints[n]={
     frozenOnB:record.frozenOnB.mae,
     refitOnB:evaluate(refit,bTest).mae,
     persistentOnB:evaluate({model:persistent.readout,feature:x=>persistent.transform(x)},bTest).mae,
     persistentOnA:evaluate({model:persistent.readout,feature:x=>persistent.transform(x)},aTest).mae,
     refitOnA:evaluate(refit,aTest).mae,
     components:persistent.componentCount,
     updates:persistent.updates,
     retainedRows:persistent.retainedObservationCount
    };
   }
  }
  perSeed.push(record);
 }
 const result={experiment:'persistent Oja representation + online normalized-LMS predictor under sensor remapping and dynamics shift',seeds:seedCount,trainingA:700,adaptationStreamB:400,heldOutPerRegime:250,checkpoints:[50,100,200,400],learnerProtocol:'Initialize once from regime A; for each regime-B transition update running mean, Oja representation and readout exactly once; no reset, batch refit, replay or retained observation rows.',perSeed,summary:{originalOnA:ci(perSeed.map(x=>x.originalOnA.mae)),frozenOnB:ci(perSeed.map(x=>x.frozenOnB.mae)),persistentOnB:{},persistentOnA:{},refitOnB:{},refitOnA:{}}};
 for(const n of [50,100,200,400])for(const [key,field] of [['persistentOnB','persistentOnB'],['persistentOnA','persistentOnA'],['refitOnB','refitOnB'],['refitOnA','refitOnA']])result.summary[key][n]=ci(perSeed.map(x=>x.checkpoints[n][field]));
 return result;
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runPersistentShiftBenchmark(Number(process.env.SEEDS||20)),null,2));
