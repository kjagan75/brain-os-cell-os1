const DELTA=Object.freeze({up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]});
const ACTIONS=Object.keys(DELTA);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const rotate=(v,forward)=>{const right=[-forward[1],forward[0]];return [dot(v,forward),dot(v,right)];};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function frameFor(observation){
 const [x,y]=observation.position,[gx,gy]=observation.goal,dx=gx-x,dy=gy-y;
 return Math.abs(dx)>=Math.abs(dy)?[Math.sign(dx)||1,0]:[0,Math.sign(dy)||1];
}
/** Rotation-normalised local representation; no world ID, seed or absolute position. */
export function encodeRelationalState(observation){
 if(!observation||!Array.isArray(observation.position)||!Array.isArray(observation.goal))throw new TypeError("observation requires position and goal");
 const [x,y]=observation.position,forward=frameFor(observation),visible=new Map();
 for(const c of observation.visible??[]){const rel=rotate([c.x-x,c.y-y],forward);visible.set(rel.join(","),c.type??"unknown");}
 const front=forward,right=[-forward[1],forward[0]],back=[-front[0],-front[1]],left=[-right[0],-right[1]];
 const tile=v=>visible.get(v.join(","))??"unknown";
 const [along,cross]=rotate([observation.goal[0]-x,observation.goal[1]-y],forward);
 return Object.freeze({hasKey:Boolean(observation.hasKey),goal:[along,cross],local:[front,right,back,left].map(tile)});
}
function actionIndex(action,forward){const v=DELTA[action],right=[-forward[1],forward[0]];const f=dot(v,forward),r=dot(v,right);return f===1?0:r===1?1:f===-1?2:3;}
function actionName(index){return ["forward","right","back","left"][index];}
export class SharedTransitionModel{
 constructor(snapshot=null){this.transitions=new Map(snapshot?.transitions??[]);this.frozen=Boolean(snapshot?.frozen);this.writeCount=snapshot?.writeCount??0;}
 predict(observation,action){
  if(!DELTA[action])throw new RangeError("unknown action");
  const frame=frameFor(observation),relativeAction=actionIndex(action,frame),key=JSON.stringify(encodeRelationalState(observation))+"|"+relativeAction,row=this.transitions.get(key);
  if(!row)return {supported:false,count:0,uncertainty:1,outcome:null};
  return {supported:true,count:row.count,uncertainty:1/(1+row.count),outcome:{...row.outcome}};
 }
 learn(before,action,after){
  if(this.frozen)throw new Error("shared transition model is frozen");
  if(!DELTA[action])throw new RangeError("unknown action");
  const frame=frameFor(before),relativeAction=actionIndex(action,frame),key=JSON.stringify(encodeRelationalState(before))+"|"+relativeAction;
  const delta=[after.position[0]-before.position[0],after.position[1]-before.position[1]],relativeDelta=rotate(delta,DELTA[action]);
  const outcome={relativeDelta,hasKey:Boolean(after.hasKey),done:Boolean(after.done??false)};
  const old=this.transitions.get(key);
  if(old&&!same(old.outcome,outcome))throw new Error("conflicting relational transition");
  this.transitions.set(key,{outcome,count:(old?.count??0)+1});this.writeCount++;
  return this.predict(before,action);
 }
 freeze(){this.frozen=true;return this;}
 snapshot(){return {schemaVersion:2,frozen:this.frozen,writeCount:this.writeCount,transitions:[...this.transitions].sort(([a],[b])=>a.localeCompare(b))};}
 get size(){return this.transitions.size;}
}
export function restoreSharedTransitionModel(snapshot){
 if(!snapshot||snapshot.schemaVersion!==2||!Array.isArray(snapshot.transitions))throw new TypeError("invalid shared transition model snapshot");
 return new SharedTransitionModel(snapshot);
}
