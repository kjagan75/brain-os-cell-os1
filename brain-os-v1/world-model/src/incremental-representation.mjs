const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.sqrt(dot(a,a));
function random(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296}}
function orthogonalize(vectors){const out=[];for(const source of vectors){let v=source.slice();for(const q of out){const d=dot(v,q);v=v.map((x,i)=>x-d*q[i])}const n=norm(v);if(n>1e-10)out.push(v.map(x=>x/n))}return out}
export class IncrementalPca{
 constructor(inputSize,{maxComponents=8,energy=.97,learningRate=.035,seed=17}={}){this.inputSize=inputSize;this.maxComponents=Math.min(maxComponents,inputSize);this.energy=energy;this.learningRate=learningRate;const rng=random(seed);this.mean=Array(inputSize).fill(0);this.components=orthogonalize(Array.from({length:this.maxComponents},()=>Array.from({length:inputSize},()=>rng()*2-1)));this.energyEstimates=Array(this.components.length).fill(0);this.count=0;this.componentCount=0;this.explainedVariance=0}
 update(x){if(x.length!==this.inputSize)throw new Error('sensor dimension mismatch');this.count++;for(let j=0;j<this.inputSize;j++)this.mean[j]+=(x[j]-this.mean[j])/this.count;const residual=x.map((v,j)=>v-this.mean[j]);const rate=this.learningRate/Math.sqrt(1+this.count/250);for(let k=0;k<this.components.length;k++){const w=this.components[k],score=dot(w,residual);this.energyEstimates[k]+=(score*score-this.energyEstimates[k])/Math.min(this.count,500);for(let j=0;j<this.inputSize;j++)w[j]+=rate*score*(residual[j]-score*w[j]);const projection=dot(residual,w);for(let j=0;j<this.inputSize;j++)residual[j]-=projection*w[j]}this.components=orthogonalize(this.components);return this}
 fit(rows){for(const row of rows)this.update(row.x);this.selectDimension();return this}
 selectDimension(){const total=this.energyEstimates.reduce((s,v)=>s+Math.max(0,v),0);let sum=0,k=0;while(k<this.energyEstimates.length&&sum/Math.max(total,1e-15)<this.energy){sum+=Math.max(0,this.energyEstimates[k]);k++}this.componentCount=Math.max(1,k);this.explainedVariance=sum/Math.max(total,1e-15);return this.componentCount}
 transform(x){return this.components.slice(0,this.componentCount).map(w=>dot(w,x.map((v,j)=>v-this.mean[j])))}
 reconstruct(x){const scores=this.transform(x),out=this.mean.slice();for(let k=0;k<scores.length;k++)for(let j=0;j<this.inputSize;j++)out[j]+=this.components[k][j]*scores[k];return out}
}
