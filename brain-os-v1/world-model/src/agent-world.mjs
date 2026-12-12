const clamp=(v,min=-1,max=1)=>Math.max(min,Math.min(max,v));
export const ACTIONS=Array.from({length:21},(_,i)=>(i-10)/10);
export function worldTransition(state,action){return clamp(0.58*state+0.28*action+0.12*state*state*state);}
export function generateExploration({steps=240,initialState=-0.7}={}){
 let state=initialState;const rows=[],sequence=[-1,0,1,1,0,-1,1,-1,0];
 for(let i=0;i<steps;i++){const action=sequence[i%sequence.length],next=worldTransition(state,action);rows.push({state,action,next});state=next;}
 return rows;
}
