const SENSOR_SIZE=6;
const clamp=(v,min=-1,max=1)=>Math.max(min,Math.min(max,v));
export function makeRandom(seed){let state=seed>>>0;return()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};}
function gaussian(rng){const a=Math.max(rng(),1e-12),b=rng();return Math.sqrt(-2*Math.log(a))*Math.cos(2*Math.PI*b);}
function makeSensorMap(seed=1907){
 const rng=makeRandom(seed),columns=[];
 while(columns.length<3){
  let v=Array.from({length:SENSOR_SIZE},()=>rng()*2-1);
  for(const c of columns){const d=v.reduce((s,x,i)=>s+x*c[i],0);v=v.map((x,i)=>x-d*c[i]);}
  const n=Math.sqrt(v.reduce((s,x)=>s+x*x,0));
  if(n>1e-8)columns.push(v.map(x=>x/n));
 }
 return Array.from({length:SENSOR_SIZE},(_,i)=>columns.map(c=>c[i]));
}
const SENSOR_MAP=makeSensorMap();
function sense(state,rng,noise){return SENSOR_MAP.map(row=>row.reduce((s,v,j)=>s+v*state[j],0)+noise*gaussian(rng));}
function transition(z,a,rng,noise){
 return [
  clamp(.70*z[0]+.12*z[1]+.18*a[0]+noise*gaussian(rng)),
  clamp(.66*z[1]-.09*z[0]+.17*a[1]+noise*gaussian(rng)),
  clamp(.72*z[2]+.08*z[0]+.10*a[0]-.08*a[1]+noise*gaussian(rng))
 ];
}
export function createWorld({seed=1,initialState=null,observationNoise=.002,processNoise=.001}={}){
 const rng=makeRandom(seed);
 let state=initialState?initialState.slice():Array.from({length:3},()=>rng()*.6-.3);
 const observe=()=>sense(state,rng,observationNoise);
 return {
  currentObservation:observe,
  step(action){
   if(!Array.isArray(action)||action.length!==2||action.some(v=>!Number.isFinite(v)||Math.abs(v)>1))throw new Error('action must contain two finite values in [-1,1]');
   const x=observe(),next=transition(state,action,rng,processNoise),y=sense(next,rng,observationNoise);
   state=next;
   return {x,action:action.slice(),y};
  },
  // Evaluation-only access. The learner receives only x, action and y.
  evaluationState(){return state.slice();}
 };
}
export function collectTransitions({seed=1,steps=700,initialState=null}={}){
 const world=createWorld({seed,initialState}),actions=makeRandom(seed+7919),rows=[];
 for(let i=0;i<steps;i++)rows.push(world.step([actions()*2-1,actions()*2-1]));
 return rows;
}
export function createGoal({seed=999,action=[1,-1],settleSteps=100}={}){
 const world=createWorld({seed,initialState:[0,0,0]});
 for(let i=0;i<settleSteps;i++)world.step(action);
 return {observation:world.currentObservation(),evaluationState:world.evaluationState()};
}
export const ACTION_SET=Array.from({length:9},(_,i)=>[(i%3)-1,Math.floor(i/3)-1]);
export const SENSOR_COUNT=SENSOR_SIZE;
