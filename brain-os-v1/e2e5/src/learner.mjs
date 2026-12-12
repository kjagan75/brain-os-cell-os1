import {EXPERIMENT_ACTIONS} from "./world.mjs";
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export class CausalLearner{constructor({rate=.28,weights=null,updates=0}={}){this.rate=rate;this.updates=updates;this.weights=weights?weights.map(r=>r.slice()):Array.from({length:2},()=>Array(5).fill(0));this.actionCounts=new Map();}
features(x,a){if(x.length!==2||a.length!==2)throw Error("expected two state/action dimensions");return[...x,...a,1];}
predict(x,a){const f=this.features(x,a);return this.weights.map(w=>dot(w,f));}
observe(row){const f=this.features(row.x,row.action),pred=this.predict(row.x,row.action),norm=1+dot(f,f);for(let o=0;o<2;o++){const scale=this.rate*(row.y[o]-pred[o])/norm;for(let j=0;j<5;j++)this.weights[o][j]+=scale*f[j];}const k=row.action.join(",");this.actionCounts.set(k,(this.actionCounts.get(k)||0)+1);this.updates++;}
chooseExperiment(){return EXPERIMENT_ACTIONS.slice().sort((a,b)=>(this.actionCounts.get(a.join(","))||0)-(this.actionCounts.get(b.join(","))||0))[0].slice();}
clone(){return new CausalLearner({rate:this.rate,weights:this.weights,updates:this.updates});}
get causalLinks(){return{xToX:this.weights[0][0],yToX:this.weights[0][1],xToY:this.weights[1][0],yToY:this.weights[1][1]};}}