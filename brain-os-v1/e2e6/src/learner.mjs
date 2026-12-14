import {ACTIONS} from "./world.mjs";
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export class InformationGainLearner{
 constructor({noiseVariance=1e-4,priorVariance=100,theta=null,covariance=null,updates=0,tieState=123456789}={}){this.noiseVariance=noiseVariance;this.updates=updates;this.tieState=tieState>>>0;this.theta=theta?theta.map(r=>r.slice()):Array.from({length:2},()=>Array(5).fill(0));this.P=covariance?covariance.map(r=>r.slice()):Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>i===j?priorVariance:0));this.counts=new Map();}
 features(x,a){if(x.length!==2||a.length!==2)throw Error("expected two state and action dimensions");return[...x,...a,1];}
 predict(x,a){const f=this.features(x,a);return this.theta.map(w=>dot(w,f));}
 informationGain(x,a){const f=this.features(x,a),pf=this.P.map(row=>dot(row,f)),leverage=dot(f,pf);return Math.log1p(Math.max(0,leverage)/this.noiseVariance);}
 choose(x){if(ACTIONS.some(a=>(this.counts.get(a.join(",") )||0)<5))return this.chooseLeastTested();let best=-Infinity,candidates=[];for(const a of ACTIONS){const score=this.informationGain(x,a);if(score>best+1e-12){best=score;candidates=[a];}else if(Math.abs(score-best)<=1e-12)candidates.push(a);}this.tieState=(1664525*this.tieState+1013904223)>>>0;return candidates[this.tieState%candidates.length].slice();}
 chooseLeastTested(){const min=Math.min(...ACTIONS.map(a=>this.counts.get(a.join(","))||0)),candidates=ACTIONS.filter(a=>(this.counts.get(a.join(","))||0)===min);this.tieState=(1664525*this.tieState+1013904223)>>>0;return candidates[this.tieState%candidates.length].slice();}
 observe(row){const f=this.features(row.x,row.action),pf=this.P.map(r=>dot(r,f)),denom=this.noiseVariance+dot(f,pf),gain=pf.map(v=>v/denom),pred=this.predict(row.x,row.action);for(let o=0;o<2;o++){const e=row.y[o]-pred[o];for(let j=0;j<5;j++)this.theta[o][j]+=gain[j]*e;}for(let i=0;i<5;i++)for(let j=0;j<5;j++)this.P[i][j]-=gain[i]*pf[j];const key=row.action.join(",");this.counts.set(key,(this.counts.get(key)||0)+1);this.updates++;}
 get causalLinks(){return{xToX:this.theta[0][0],yToX:this.theta[0][1],xToY:this.theta[1][0],yToY:this.theta[1][1]};}
 get meanPosteriorVariance(){return this.P.reduce((s,row,i)=>s+row[i],0)/this.P.length;}
}