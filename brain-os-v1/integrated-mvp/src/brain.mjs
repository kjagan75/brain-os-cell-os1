import { DatabaseSync } from "node:sqlite";
import { ACTIONS } from "./keylock-world.mjs";

const keyOf=(x,y)=>x+","+y;
const delta={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
const parseKey=k=>k.split(",").map(Number);
const distance=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]);

export class BrainOS {
  constructor(databasePath) {
    this.db=new DatabaseSync(databasePath);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS brain_state(id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS experiences(id INTEGER PRIMARY KEY AUTOINCREMENT, episode INTEGER NOT NULL, step INTEGER NOT NULL, payload TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS experiences_episode_step ON experiences(episode,step);`);
    this.saveState=this.db.prepare("INSERT INTO brain_state(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload");
    this.loadState=this.db.prepare("SELECT payload FROM brain_state WHERE id=1");
    this.insertExperience=this.db.prepare("INSERT INTO experiences(episode,step,payload) VALUES(?,?,?)");
    this.countExperiences=this.db.prepare("SELECT COUNT(*) AS n FROM experiences");
    this.map=new Map(); this.transitions=new Map(); this.episode=0;
    const saved=this.loadState.get();
    if(saved){const s=JSON.parse(saved.payload);this.map=new Map(s.map);this.transitions=new Map(s.transitions);this.episode=s.episode??0;}
  }
  observe(observation) {
    for(const cell of observation.visible) this.map.set(keyOf(cell.x,cell.y),cell.type);
    const currentKey=keyOf(...observation.position);\n    if(this.map.get(currentKey)!=="key") this.map.set(currentKey,observation.hasKey?"floor":"start");
  }
  neighbors(position) {
    return ACTIONS.map(action=>{const [dx,dy]=delta[action];return {action,position:[position[0]+dx,position[1]+dy]};});
  }
  knownPath(start,target,hasKey) {
    const queue=[keyOf(...start)], previous=new Map([[queue[0],null]]), via=new Map();
    const targetKey=keyOf(...target);
    while(queue.length){
      const current=queue.shift();
      if(current===targetKey){
        const actions=[];let cursor=current;
        while(previous.get(cursor)!==null){actions.push(via.get(cursor));cursor=previous.get(cursor);}
        return actions.reverse();
      }
      const p=parseKey(current);
      for(const {action,position} of this.neighbors(p)){
        const k=keyOf(...position),tile=this.map.get(k);
        if(!tile || tile==="wall" || (tile==="door"&&!hasKey) || previous.has(k))continue;
        previous.set(k,current);via.set(k,action);queue.push(k);
      }
    }
    return null;
  }
  chooseAction(observation) {
    const {position,hasKey,goal}=observation;
    const knownKey=[...this.map.entries()].find(([,tile])=>tile==="key");
    if(!hasKey && knownKey){
      const path=this.knownPath(position,parseKey(knownKey[0]),hasKey);
      if(path?.length)return {action:path[0],reason:"navigate-to-observed-key",uncertainty:0};
    }
    if(hasKey){
      const path=this.knownPath(position,goal,true);
      if(path?.length)return {action:path[0],reason:"navigate-to-observed-goal",uncertainty:0};
    }
    // Explore the nearest reachable frontier. Unknown adjacent cells are tried only
    // after the current observation has marked all visible walls and traversable cells.
    const frontier=[];
    for(const [cell,tile] of this.map){
      if(tile==="wall")continue;
      const p=parseKey(cell);
      const path=this.knownPath(position,p,hasKey);
      if(path===null)continue;
      const unknown=this.neighbors(p).filter(n=>!this.map.has(keyOf(...n.position)));
      if(unknown.length)frontier.push({path,unknown,score:unknown.length*10-path.length});
    }
    frontier.sort((a,b)=>b.score-a.score||a.path.length-b.path.length);
    if(frontier.length){
      if(frontier[0].path.length)return {action:frontier[0].path[0],reason:"explore-known-frontier",uncertainty:1};
      const next=frontier[0].unknown[0];
      return {action:next.action,reason:"probe-unknown-cell",uncertainty:1};
    }
    // Fallback: probe any adjacent unknown cell; avoid repeating known blocked moves.
    const unknown=this.neighbors(position).filter(n=>!this.map.has(keyOf(...n.position)));
    if(unknown.length)return {action:unknown[0].action,reason:"probe-unknown-cell",uncertainty:1};
    return {action:"up",reason:"no-known-frontier",uncertainty:1};
  }
  stateKey(observation) {
    return JSON.stringify({position:observation.position,hasKey:observation.hasKey});
  }
  predict(observation,action) {
    const k=this.stateKey(observation)+"|"+action, row=this.transitions.get(k);
    return row?{supported:true,next:row.next,count:row.count,uncertainty:1/(1+row.count)}:
      {supported:false,next:null,count:0,uncertainty:1};
  }
  learn(before,action,after,episode,step) {
    const prediction=this.predict(before,action);
    const k=this.stateKey(before)+"|"+action, old=this.transitions.get(k);
    const next={position:after.position,hasKey:after.hasKey};
    const consistent=old?JSON.stringify(old.next)===JSON.stringify(next):true;
    this.transitions.set(k,{next,count:(old?.count??0)+1,consistent:old?old.consistent&&consistent:true});
    const trace={before:{position:before.position,hasKey:before.hasKey},action,prediction,
      actual:next,predictionCorrect:prediction.supported?JSON.stringify(prediction.next)===JSON.stringify(next):null,
      transitionConsistent:consistent};
    this.insertExperience.run(episode,step,JSON.stringify(trace));
    return trace;
  }
  persist() {
    this.saveState.run(JSON.stringify({schemaVersion:1,map:[...this.map],transitions:[...this.transitions],episode:this.episode}));
  }
  runEpisode(world,{maxSteps=100,episode=this.episode+1}={}) {
    let observation=world.observe(),done=false;const trace=[];
    this.observe(observation);
    for(let step=0;step<maxSteps&&!done;step++){
      const decision=this.chooseAction(observation);
      const result=world.step(decision.action),after=result.observation;
      const learned=this.learn(observation,decision.action,after,episode,step);
      this.observe(after);
      trace.push({step,decision,learned,reward:result.reward,position:after.position,hasKey:after.hasKey});
      observation=after;done=result.done;
    }
    this.episode=Math.max(this.episode,episode);
    this.persist();
    return {success:done,steps:trace.length,hasKey:observation.hasKey,position:observation.position,
      discoveredCells:this.map.size,learnedTransitions:this.transitions.size,trace};
  }
  get experienceCount(){return Number(this.countExperiences.get().n);}
  close(){this.persist();this.db.close();}
}
