const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export class LinearDynamics{
 constructor(stateSize,actionSize=2,{rate=.35,weights=null,updates=0}={}){
  if(!Number.isInteger(stateSize)||stateSize<1)throw new Error('stateSize must be positive');
  this.stateSize=stateSize;this.actionSize=actionSize;this.rate=rate;this.updates=updates;
  this.weights=weights?weights.map(r=>r.slice()):Array.from({length:stateSize},()=>Array(stateSize+actionSize+1).fill(0));
  if(this.weights.length!==stateSize||this.weights.some(r=>r.length!==stateSize+actionSize+1))throw new Error('invalid dynamics weights');
 }
 features(state,action){if(state.length!==this.stateSize||action.length!==this.actionSize)throw new Error('dynamics input dimension mismatch');return [...state,...action,1];}
 predict(state,action){const f=this.features(state,action);return this.weights.map(w=>dot(w,f));}
 learn(state,action,target){const f=this.features(state,action),prediction=this.predict(state,action),norm=1+dot(f,f);for(let o=0;o<this.stateSize;o++){const scale=this.rate*(target[o]-prediction[o])/norm;for(let j=0;j<f.length;j++)this.weights[o][j]+=scale*f[j];}this.updates++;return prediction;}
 toJSON(){return{stateSize:this.stateSize,actionSize:this.actionSize,rate:this.rate,updates:this.updates,weights:this.weights.map(r=>r.slice())};}
 get parameterCount(){return this.weights.reduce((s,r)=>s+r.length,0);}
}
export function inversePca(pca,scores){const out=pca.mean.slice();for(let k=0;k<pca.components.length;k++)for(let i=0;i<out.length;i++)out[i]+=pca.components[k][i]*scores[k];return out;}
