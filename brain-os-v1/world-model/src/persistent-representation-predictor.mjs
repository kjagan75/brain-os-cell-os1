import {MultiOutputLinear} from './representation-learning.mjs';

const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function orthonormalize(vectors){
  const out=[];
  for(const source of vectors){
    let v=source.slice();
    for(const basis of out){const d=dot(v,basis);v=v.map((x,i)=>x-d*basis[i])}
    const n=Math.sqrt(dot(v,v));
    if(n>1e-10)out.push(v.map(x=>x/n));
  }
  return out;
}

// A single stateful learner: Oja subspace updates and normalized-LMS readout updates.
// It never stores or replays observations, and never reconstructs its PCA/readout at checkpoints.
export class PersistentRepresentationPredictor{
  constructor(pca,readout,{representationRate=.008,readoutRate=.035}={}){
    this.inputSize=pca.mean.length;
    this.mean=pca.mean.slice();
    this.components=pca.components.map(v=>v.slice());
    this.readout=readout;
    this.representationRate=representationRate;
    this.readoutRate=readoutRate;
    this.observations=0;
    this.updates=0;
  }
  transform(x){const centered=x.map((v,i)=>v-this.mean[i]);return this.components.map(c=>dot(c,centered))}
  predictRow(x,u){const action=Array.isArray(u)?u:[u];return this.readout.predict([...this.transform(x),...action])}
  update(row){
    if(row.x.length!==this.inputSize||row.y.length!==this.inputSize)throw new Error('sensor dimension mismatch');
    this.observations++;
    const oldMean=this.mean.slice();
    for(let i=0;i<this.inputSize;i++)this.mean[i]+=(row.x[i]-this.mean[i])/this.observations;
    const centered=row.x.map((v,i)=>v-oldMean[i]);
    // Oja's subspace rule; orthonormalization prevents component collapse.
    const scores=this.components.map(c=>dot(c,centered));
    const updated=this.components.map((c,k)=>c.map((v,i)=>v+this.representationRate*(centered[i]*scores[k]-scores[k]*scores[k]*v)));
    const basis=orthonormalize(updated);
    if(basis.length===this.components.length)this.components=basis;
    const features=[...this.transform(row.x),...(Array.isArray(row.u)?row.u:[row.u]),1];
    const prediction=this.readout.weights.map(w=>dot(w,features));
    const rate=this.readoutRate;
    const scaleBase=rate/(1+dot(features,features));
    for(let o=0;o<this.inputSize;o++){
      const error=row.y[o]-prediction[o],scale=scaleBase*error;
      for(let j=0;j<features.length;j++)this.readout.weights[o][j]+=scale*features[j];
    }
    this.updates++;
    return this;
  }
  get retainedObservationCount(){return 0}
  get componentCount(){return this.components.length}
}
