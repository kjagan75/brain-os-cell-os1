const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
export const pairFeatures=u=>[u[0]*u[1],u[0]*u[2],u[1]*u[2]];

// Keeps the validated additive model frozen. Only the small interaction residual head learns.
export class InteractionResidualLearner{
  constructor({base,rate=0.45}={}){
    if(!base||base.actionSize!==3)throw new Error('a trained three-action additive base model is required');
    this.base=base;this.rate=rate;
    this.weights=Array.from({length:base.stateSize},()=>[0,0,0]);
    this.updates=0;this.retainedObservationCount=0;
  }
  predict(x,u){
    const basePrediction=this.base.predict(x,u),features=pairFeatures(u);
    return basePrediction.map((value,i)=>value+dot(this.weights[i],features));
  }
  learn(row){
    const features=pairFeatures(row.u),prediction=this.predict(row.x,row.u);
    const norm=1+dot(features,features);
    for(let output=0;output<this.base.stateSize;output++){
      const error=row.y[output]-prediction[output],scale=this.rate*error/norm;
      for(let j=0;j<3;j++)this.weights[output][j]+=scale*features[j];
    }
    this.updates++;return prediction;
  }
  get parameterCount(){return this.weights.reduce((sum,row)=>sum+row.length,0);}
}
