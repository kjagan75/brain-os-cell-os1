const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function orthonormalize(vectors){const out=[];for(const source of vectors){let v=source.slice();for(const b of out){const d=dot(v,b);v=v.map((x,i)=>x-d*b[i])}const n=Math.sqrt(dot(v,v));if(n>1e-10)out.push(v.map(x=>x/n))}return out}

// Slow path is immutable. Fast path learns a residual correction on a rapidly adapting
// subspace. A slow-path reconstruction novelty gate suppresses that correction on familiar inputs.
export class DualTimescalePredictor{
 constructor({slowPca,slowReadout,noveltyThreshold,fastRepresentationRate=.035,fastMeanRate=.08,fastReadoutRate=.18}){
  this.inputSize=slowPca.mean.length;this.slowMean=slowPca.mean.slice();this.slowComponents=slowPca.components.map(v=>v.slice());this.slowReadout=slowReadout;
  this.fastMean=slowPca.mean.slice();this.fastComponents=slowPca.components.map(v=>v.slice());
  this.fastWeights=Array.from({length:this.inputSize},()=>Array(this.fastComponents.length+4).fill(0));
  this.noveltyThreshold=noveltyThreshold;this.fastRepresentationRate=fastRepresentationRate;this.fastMeanRate=fastMeanRate;this.fastReadoutRate=fastReadoutRate;this.updates=0;
 }
 project(x,mean,components){const d=x.map((v,i)=>v-mean[i]);return components.map(c=>dot(c,d))}
 slowPrediction(x,u){const a=Array.isArray(u)?u:[u];return this.slowReadout.predict([...this.project(x,this.slowMean,this.slowComponents),...a])}
 novelty(x){const z=this.project(x,this.slowMean,this.slowComponents);let residual=0,total=0;const centered=x.map((v,i)=>v-this.slowMean[i]);const reconstruction=this.slowMean.slice();for(let k=0;k<z.length;k++)for(let i=0;i<this.inputSize;i++)reconstruction[i]+=this.slowComponents[k][i]*z[k];for(let i=0;i<this.inputSize;i++){residual+=(x[i]-reconstruction[i])**2;total+=centered[i]**2}return residual/Math.max(total,1e-12)}
 gate(x){const score=this.novelty(x),t=this.noveltyThreshold;return clamp((score-t)/Math.max(t,1e-6),0,1)}
 predictRow(x,u){const base=this.slowPrediction(x,u),z=this.project(x,this.fastMean,this.fastComponents),a=Array.isArray(u)?u:[u],f=[...z,...a,1],g=this.gate(x);return base.map((v,i)=>v+g*dot(this.fastWeights[i],f))}
 update(row){
  if(row.x.length!==this.inputSize||row.y.length!==this.inputSize)throw new Error('sensor dimension mismatch');
  const base=this.slowPrediction(row.x,row.u),oldMean=this.fastMean.slice();
  for(let i=0;i<this.inputSize;i++)this.fastMean[i]+=this.fastMeanRate*(row.x[i]-this.fastMean[i]);
  const centered=row.x.map((v,i)=>v-oldMean[i]),scores=this.fastComponents.map(c=>dot(c,centered));
  const moved=this.fastComponents.map((c,k)=>c.map((v,i)=>v+this.fastRepresentationRate*(centered[i]*scores[k]-scores[k]*scores[k]*v)));
  const basis=orthonormalize(moved);if(basis.length===this.fastComponents.length)this.fastComponents=basis;
  const z=this.project(row.x,this.fastMean,this.fastComponents),a=Array.isArray(row.u)?row.u:[row.u],features=[...z,...a,1];
  const scaleBase=this.fastReadoutRate/(1+dot(features,features));
  for(let o=0;o<this.inputSize;o++){const p=dot(this.fastWeights[o],features),error=row.y[o]-base[o]-p,scale=scaleBase*error;for(let j=0;j<features.length;j++)this.fastWeights[o][j]+=scale*features[j]}
  this.updates++;return this;
 }
 get retainedObservationCount(){return 0}
}
