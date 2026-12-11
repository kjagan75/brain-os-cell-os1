import {MultiOutputLinear} from './representation-learning.mjs';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function orthonormalize(vectors){const out=[];for(const source of vectors){let v=source.slice();for(const b of out){const d=dot(v,b);v=v.map((x,i)=>x-d*b[i])}const n=Math.sqrt(dot(v,v));if(n>1e-10)out.push(v.map(x=>x/n))}return out}

// Slow A model is immutable. A prequential error monitor opens a separate fast residual learner.
// Each row is predicted before its target is observed; only then may the monitor and fast path update.
export class PredictionErrorDualPredictor{
 constructor({slowPca,slowReadout,errorThreshold,emaRate=.12,fastRepresentationRate=.02,fastMeanRate=.04,fastReadoutRate=.16}){
  this.inputSize=slowPca.mean.length;this.slowMean=slowPca.mean.slice();this.slowComponents=slowPca.components.map(v=>v.slice());this.slowReadout=slowReadout;
  this.fastMean=slowPca.mean.slice();this.fastComponents=slowPca.components.map(v=>v.slice());this.fastWeights=Array.from({length:this.inputSize},()=>Array(this.fastComponents.length+4).fill(0));
  this.errorThreshold=errorThreshold;this.emaRate=emaRate;this.fastRepresentationRate=fastRepresentationRate;this.fastMeanRate=fastMeanRate;this.fastReadoutRate=fastReadoutRate;
  this.errorEma=0;this.gateOpen=false;this.updates=0;this.gatedUpdates=0;this.predictions=0;this.lastError=null;
 }
 project(x,mean,components){const d=x.map((v,i)=>v-mean[i]);return components.map(c=>dot(c,d))}
 slowPrediction(x,u){const a=Array.isArray(u)?u:[u];return this.slowReadout.predict([...this.project(x,this.slowMean,this.slowComponents),...a])}
 predictRow(x,u){this.predictions++;const base=this.slowPrediction(x,u);if(!this.gateOpen)return base;const z=this.project(x,this.fastMean,this.fastComponents),a=Array.isArray(u)?u:[u],f=[...z,...a,1];return base.map((v,i)=>v+dot(this.fastWeights[i],f))}
 errorScore(prediction,target){let sum=0,scale=0;for(let i=0;i<target.length;i++){sum+=(prediction[i]-target[i])**2;scale+=target[i]**2}return Math.sqrt(sum/target.length)/Math.max(Math.sqrt(scale/target.length),1e-6)}
 observe(row){
  if(row.x.length!==this.inputSize||row.y.length!==this.inputSize)throw new Error('sensor dimension mismatch');
  const prediction=this.predictRow(row.x,row.u),score=this.errorScore(prediction,row.y);
  this.errorEma=this.predictions===1?score:this.emaRate*score+(1-this.emaRate)*this.errorEma;
  this.lastError=score;this.gateOpen=this.errorEma>this.errorThreshold;
  if(this.gateOpen){this.updateFast(row);this.gatedUpdates++}
  this.updates++;return {prediction,error:score,errorEma:this.errorEma,gateOpen:this.gateOpen};
 }
 updateFast(row){
  const oldMean=this.fastMean.slice();for(let i=0;i<this.inputSize;i++)this.fastMean[i]+=this.fastMeanRate*(row.x[i]-this.fastMean[i]);
  const centered=row.x.map((v,i)=>v-oldMean[i]),scores=this.fastComponents.map(c=>dot(c,centered));
  const moved=this.fastComponents.map((c,k)=>c.map((v,i)=>v+this.fastRepresentationRate*(centered[i]*scores[k]-scores[k]*scores[k]*v)));
  const basis=orthonormalize(moved);if(basis.length===this.fastComponents.length)this.fastComponents=basis;
  const z=this.project(row.x,this.fastMean,this.fastComponents),a=Array.isArray(row.u)?row.u:[row.u],features=[...z,...a,1],rate=this.fastReadoutRate/(1+dot(features,features));
  const base=this.slowPrediction(row.x,row.u);
  for(let o=0;o<this.inputSize;o++){const residual=row.y[o]-base[o],p=dot(this.fastWeights[o],features),error=residual-p,scale=rate*error;for(let j=0;j<features.length;j++)this.fastWeights[o][j]+=scale*features[j]}
 }
 get retainedObservationCount(){return 0}
}
