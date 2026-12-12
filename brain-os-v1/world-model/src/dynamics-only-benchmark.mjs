import {generateShiftedWorld} from './shifted-representation-world.mjs';
import {SENSOR_COUNT} from './representation-world.mjs';
import {IncrementalPca} from './incremental-representation.mjs';
import {MultiOutputLinear,evaluateRepresentationPredictor} from './representation-learning.mjs';
import {PersistentRepresentationPredictor} from './persistent-representation-predictor.mjs';
import {DualTimescalePredictor} from './dual-timescale-predictor.mjs';
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const ci=a=>{const m=mean(a),sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1));return {mean:m,ci95:[m-1.96*sd/Math.sqrt(a.length),m+1.96*sd/Math.sqrt(a.length)]}};
function fit(rows){const pca=new IncrementalPca(SENSOR_COUNT,{energy:.97,maxComponents:8}).fit(rows);const model=new MultiOutputLinear(pca.componentCount+3,SENSOR_COUNT).fit(rows,x=>pca.transform(x));return {pca,model,feature:x=>pca.transform(x)}}
const evalModel=(model,feature,rows)=>evaluateRepresentationPredictor(model,feature,rows).mae;
function gateThreshold(pca,rows){const scores=rows.map(r=>{const d=r.x.map((v,i)=>v-pca.mean[i]),z=pca.transform(r.x),rec=pca.mean.slice();for(let k=0;k<z.length;k++)for(let i=0;i<rec.length;i++)rec[i]+=pca.components[k][i]*z[k];let e=0,t=0;for(let i=0;i<d.length;i++){e+=(r.x[i]-rec[i])**2;t+=d[i]**2}return e/Math.max(t,1e-12)}).sort((a,b)=>a-b);return scores[Math.floor(.99*(scores.length-1))]*1.15}
function evalDual(m,rows){let sum=0,count=0;for(const r of rows){const p=m.predictRow(r.x,r.u);for(let i=0;i<p.length;i++){sum+=Math.abs(p[i]-r.y[i]);count++}}return sum/count}
function evalPersistent(m,rows){let sum=0,count=0;for(const r of rows){const p=m.predictRow(r.x,r.u);for(let i=0;i<p.length;i++){sum+=Math.abs(p[i]-r.y[i]);count++}}return sum/count}
export function runDynamicsOnlyBenchmark(seedCount=20){
 const perSeed=[];
 for(let seed=1;seed<=seedCount;seed++){
  const a=generateShiftedWorld({seed:seed*11+1,steps:700,mappingSeed:101,regime:1}),aTest=generateShiftedWorld({seed:seed*11+2,steps:250,mappingSeed:101,regime:1}),b=generateShiftedWorld({seed:seed*11+3,steps:400,mappingSeed:101,regime:2}),bTest=generateShiftedWorld({seed:seed*11+4,steps:250,mappingSeed:101,regime:2});
  const original=fit(a),dualBase=fit(a),persistentBase=fit(a),threshold=gateThreshold(original.pca,a),dual=new DualTimescalePredictor({slowPca:dualBase.pca,slowReadout:dualBase.model,noveltyThreshold:threshold}),persistent=new PersistentRepresentationPredictor(persistentBase.pca,persistentBase.model);
  const record={seed,originalOnA:evalModel(original.model,original.feature,aTest),frozenOnB:evalModel(original.model,original.feature,bTest),checkpoints:{}};
  for(let i=0;i<b.length;i++){
   dual.update(b[i]);persistent.update(b[i]);const n=i+1;
   if([50,100,200,400].includes(n)){const refit=fit(b.slice(0,n)),dualA=evalDual(dual,aTest),dualB=evalDual(dual,bTest),gateA=mean(aTest.map(r=>dual.gate(r.x))),gateB=mean(bTest.map(r=>dual.gate(r.x)));
    record.checkpoints[n]={dualOnB:dualB,dualOnA:dualA,persistentOnB:evalPersistent(persistent,bTest),persistentOnA:evalPersistent(persistent,aTest),refitOnB:evalModel(refit.model,refit.feature,bTest),refitOnA:evalModel(refit.model,refit.feature,aTest),meanGateA:gateA,meanGateB:gateB,updates:dual.updates,retainedRows:dual.retainedObservationCount}}
  }
  perSeed.push(record);
 }
 const summary={originalOnA:ci(perSeed.map(x=>x.originalOnA)),frozenOnB:ci(perSeed.map(x=>x.frozenOnB))};
 for(const [key,field] of [['dualOnB','dualOnB'],['dualOnA','dualOnA'],['persistentOnB','persistentOnB'],['persistentOnA','persistentOnA'],['refitOnB','refitOnB'],['refitOnA','refitOnA'],['meanGateA','meanGateA'],['meanGateB','meanGateB']]){summary[key]={};for(const n of [50,100,200,400])summary[key][n]=ci(perSeed.map(x=>x.checkpoints[n][field]))}
 return {experiment:'dynamics-only shift with fixed sensor mapping',seeds:seedCount,trainingA:700,adaptationStreamB:400,heldOutPerRegime:250,checkpoints:[50,100,200,400],protocol:'A and B use identical fixed sensor mixing matrix; only latent transition dynamics change. Fast/slow dual-timescale learner, persistent Oja learner, frozen A model and checkpoint-refit baseline compared. Gate threshold calibrated only on A training sensor observations. No held-out updates, replay or retained observation rows.',perSeed,summary};
}
if(import.meta.url===`file://${process.argv[1]}`)console.log(JSON.stringify(runDynamicsOnlyBenchmark(Number(process.env.SEEDS||20)),null,2));
