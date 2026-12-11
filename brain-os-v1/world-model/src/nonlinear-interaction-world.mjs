import { makeRandom } from './world.mjs';
import { CAUSAL_STATE_SIZE, TRUE_ACTION_EFFECTS } from './causal-composition-world.mjs';

export const INTERACTION_STRENGTH = 0.11;
const DECAY=[0.62,0.55,0.68,0.60];
const clamp=(v,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,v));
function gaussian(rng){const a=Math.max(rng(),1e-12),b=rng();return Math.sqrt(-2*Math.log(a))*Math.cos(2*Math.PI*b);}
export function nonlinearTransition(x,u,rng,noise=0.002){
  return x.map((value,i)=>{
    const additive=TRUE_ACTION_EFFECTS[i].reduce((sum,effect,j)=>sum+effect*u[j],0);
    const interaction=i===2?INTERACTION_STRENGTH*u[0]*u[1]:0;
    return clamp(DECAY[i]*value+additive+interaction+noise*gaussian(rng));
  });
}
function makeState(rng){return Array.from({length:CAUSAL_STATE_SIZE},()=>rng()-0.5);}
export function generateInteractionStream({seed=1,steps=300,activeActions=[0,1],noise=0.002}={}){
  const rng=makeRandom(seed),rows=[];let state=makeState(rng);
  for(let t=0;t<steps;t++){
    const u=[0,0,0];
    for(const action of activeActions)u[action]=(rng()<0.5?-1:1);
    const x=state.slice(),y=nonlinearTransition(x,u,rng,noise);
    rows.push({x,u,y});state=y;
  }
  return rows;
}
export function generateSingleActionRetentionStream({seed=1,steps=300,noise=0.002}={}){
  const rng=makeRandom(seed),rows=[];let state=makeState(rng);
  for(let t=0;t<steps;t++){
    const u=[0,0,0];
    if(t%4!==0){const action=Math.floor(rng()*3);u[action]=rng()<0.5?-1:1;}
    const x=state.slice(),y=nonlinearTransition(x,u,rng,noise);
    rows.push({x,u,y});state=y;
  }
  return rows;
}
