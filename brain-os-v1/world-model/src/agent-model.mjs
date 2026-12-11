const features=(x,u)=>[1,x,u,x*x,x*u,u*u,x*x*x];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
export class OnlineWorldModel{
 constructor({weights,updates=0,rate=0.12}={}){this.weights=weights?weights.map(row=>row.slice()):[Array(7).fill(0)];if(this.weights.length!==1||this.weights[0].length!==7)throw new Error('invalid world-model weights');this.updates=updates;this.rate=rate;}
 predict(state,action){return dot(this.weights[0],features(state,action));}
 learn({state,action,next}){const f=features(state,action),prediction=this.predict(state,action),error=next-prediction,norm=1+dot(f,f);for(let i=0;i<f.length;i++)this.weights[0][i]+=this.rate*error*f[i]/norm;this.updates++;return{prediction,error};}
 toJSON(){return{weights:this.weights,updates:this.updates,rate:this.rate};}
}
