const BASE_COUNT = 11;
const SENSOR_COUNT = 8;
const ACTION_COUNT = 2;
const FEATURE_COUNT = 64;
const RIDGE = 1e-5;
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);

function solve(matrix, vector) {
  const n=vector.length, a=matrix.map((row,i)=>[...row,vector[i]]);
  for(let col=0;col<n;col++){
    let pivot=col;
    for(let r=col+1;r<n;r++)if(Math.abs(a[r][col])>Math.abs(a[pivot][col]))pivot=r;
    if(Math.abs(a[pivot][col])<1e-12)continue;
    [a[col],a[pivot]]=[a[pivot],a[col]];
    const d=a[col][col];
    for(let j=col;j<=n;j++)a[col][j]/=d;
    for(let r=0;r<n;r++)if(r!==col){const f=a[r][col];if(f!==0)for(let j=col;j<=n;j++)a[r][j]-=f*a[col][j];}
  }
  return a.map(row=>Number.isFinite(row[n])?row[n]:0);
}

export function candidateFeatures(x, action) {
  if(!Array.isArray(x)||x.length!==SENSOR_COUNT||!Array.isArray(action)||action.length!==ACTION_COUNT)
    throw new Error('expected eight sensor values and two action values');
  const f=[1,...x,...action];
  for(let i=0;i<SENSOR_COUNT;i++)for(let j=i;j<SENSOR_COUNT;j++)f.push(x[i]*x[j]);
  for(let i=0;i<SENSOR_COUNT;i++)for(let j=0;j<ACTION_COUNT;j++)f.push(x[i]*action[j]);
  f.push(action[0]*action[1]);
  if(f.length!==FEATURE_COUNT)throw new Error('internal feature grammar size mismatch');
  return f;
}

export class OnlineFeatureDiscovery {
  constructor(state={}) {
    this.n=state.n??0;
    this.gram=state.gram?state.gram.map(r=>r.slice()):Array.from({length:FEATURE_COUNT},()=>Array(FEATURE_COUNT).fill(0));
    this.cross=state.cross?state.cross.slice():Array(FEATURE_COUNT).fill(0);
    this.y2=state.y2??0;
    this.selected=state.selected?state.selected.slice():Array.from({length:BASE_COUNT},(_,i)=>i);
    this.weights=state.weights?state.weights.slice():Array(BASE_COUNT).fill(0);
    this.maxSelected=state.maxSelected??16;
    this.selectionPenalty=state.selectionPenalty??1;
    if(!(this.selectionPenalty>0))throw new Error('selectionPenalty must be positive');
    this.updates=state.updates??0;
    this.lastPrediction=state.lastPrediction??0;
  }
  predict(x,action) {
    const f=candidateFeatures(x,action);
    return dot(this.selected.map(i=>f[i]),this.weights);
  }
  accumulate(x,action,y) {
    const f=candidateFeatures(x,action);
    this.n++;this.updates++;this.y2+=y*y;
    for(let i=0;i<FEATURE_COUNT;i++){
      this.cross[i]+=f[i]*y;
      for(let j=0;j<=i;j++){this.gram[i][j]+=f[i]*f[j];if(i!==j)this.gram[j][i]=this.gram[i][j];}
    }
  }
  observe(x,action,y) {
    const prediction=this.predict(x,action);
    this.accumulate(x,action,y);
    this.lastPrediction=prediction;
    this.refit();
    return {prediction,error:y-prediction};
  }
  refit() {
    if(this.n===0)return;
    const selected=Array.from({length:BASE_COUNT},(_,i)=>i);
    let weights=this.fitSelected(selected);
    const baseSse=Math.max(0,this.y2-dot(weights,selected.map(i=>this.cross[i])));
    const residualVariance=baseSse/Math.max(1,this.n-BASE_COUNT);
    const threshold=Math.max(1e-9,residualVariance*Math.log(Math.max(3,this.n))*this.selectionPenalty);
    const chosen=new Set(selected);
    while(selected.length<this.maxSelected){
      let best=-1,bestGain=threshold;
      for(let j=BASE_COUNT;j<FEATURE_COUNT;j++){
        if(chosen.has(j))continue;
        let corr=this.cross[j];
        for(let k=0;k<selected.length;k++)corr-=this.gram[j][selected[k]]*weights[k];
        const gain=(corr*corr)/(this.gram[j][j]+RIDGE);
        if(gain>bestGain){bestGain=gain;best=j;}
      }
      if(best<0)break;
      selected.push(best);chosen.add(best);weights=this.fitSelected(selected);
    }
    this.selected=selected;this.weights=weights;
  }
  fitSelected(indices) {
    const matrix=indices.map(i=>indices.map(j=>this.gram[i][j]+(i===j?RIDGE:0)));
    return solve(matrix,indices.map(i=>this.cross[i]));
  }
  toJSON() {
    return {version:2,n:this.n,gram:this.gram,cross:this.cross,y2:this.y2,selected:this.selected,weights:this.weights,maxSelected:this.maxSelected,selectionPenalty:this.selectionPenalty,updates:this.updates,lastPrediction:this.lastPrediction};
  }
  static fromJSON(value) {
    if(![1,2].includes(value?.version)||!Array.isArray(value.gram)||value.gram.length!==FEATURE_COUNT||!Array.isArray(value.cross)||value.cross.length!==FEATURE_COUNT)
      throw new Error('invalid persisted feature-discovery model');
    return new OnlineFeatureDiscovery({...value,selectionPenalty:value.selectionPenalty??1});
  }
  get parameterCount(){return this.selected.length;}
  get retainedObservationRows(){return 0;}
}
