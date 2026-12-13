import { DatabaseSync } from "node:sqlite";
import { ACTIONS } from "./keylock-world.mjs";
import { SharedTransitionModel, restoreSharedTransitionModel } from "./cross-layout-model.mjs";
import { RelationalObservationModel, restoreRelationalObservationModel, relationalStateKey } from "./relational-world-model.mjs";

const keyOf=(x,y)=>x+","+y;
const cellKey=(worldId,x,y)=>worldId+"|"+keyOf(x,y);
const delta={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
const parseKey=k=>k.split(",").map(Number);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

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
    this.map=new Map(); this.transitions=new Map(); this.sharedModel=new SharedTransitionModel();
    this.relationalModel=new RelationalObservationModel(); this.currentRelationalKey=null; this.relationalObservationRevision=0; this.episode=0;
    const saved=this.loadState.get();
    if(saved){const s=JSON.parse(saved.payload);this.map=new Map(s.map);this.transitions=new Map(s.transitions);this.sharedModel=s.sharedModel?restoreSharedTransitionModel(s.sharedModel):new SharedTransitionModel();
      this.relationalModel=s.relationalModel?restoreRelationalObservationModel(s.relationalModel):new RelationalObservationModel();
      this.currentRelationalKey=s.currentRelationalKey??null;this.relationalObservationRevision=s.relationalObservationRevision??0;this.episode=s.episode??0;}
  }
  /**
   * Register a real relational observation. Every observation advances the revision,
   * invalidating plans created from any earlier observation, even if the state repeats.
   */
  observeRelational(observation) {
    const key=relationalStateKey(observation);
    this.currentRelationalKey=key;
    this.relationalObservationRevision++;
    return {key,revision:this.relationalObservationRevision};
  }
  learnRelationalTransition(before,action,after,episode=this.episode,step=0) {
    const prediction=this.relationalModel.predict(before,action);
    const learned=this.relationalModel.learn(before,action,after);
    const trace={kind:"relational-observation-transition",beforeKey:relationalStateKey(before),action,
      prediction,actual:learned.observation,predictionCorrect:prediction.supported?relationalStateKey(prediction.observation)===relationalStateKey(after):null};
    this.insertExperience.run(episode,step,JSON.stringify(trace));
    return trace;
  }
  validateRelationalTransition(before,action,actualAfter,{evidenceId}={}) {
    return this.relationalModel.validate(before,action,actualAfter,{evidenceId});
  }
  planRelational(observation,actions,goalPredicate,{maxDepth=6}={}) {
    if(!Array.isArray(actions)||!actions.length||typeof goalPredicate!=="function")throw new TypeError("actions and goalPredicate are required");
    const rootKey=relationalStateKey(observation);
    if(this.currentRelationalKey===null)throw new Error("a real observation must be registered before planning");
    if(this.currentRelationalKey!==rootKey)throw new Error("planning observation is stale; register the latest real observation");
    const revision=this.relationalObservationRevision,queue=[{state:observation,actions:[],predictedStates:[observation]}],seen=new Set([rootKey]);
    while(queue.length){
      const item=queue.shift();
      if(item.actions.length&&goalPredicate(item.state))return {actions:item.actions,predictedStates:item.predictedStates,rootKey,revision,terminalKey:relationalStateKey(item.state),validated:true};
      if(item.actions.length>=maxDepth)continue;
      for(const action of actions){
        if(!this.relationalModel.canUseForMultiStep(item.state,action))continue;
        const prediction=this.relationalModel.predict(item.state,action);
        if(!prediction.validated||!prediction.observation)continue;
        const nextKey=relationalStateKey(prediction.observation);
        if(seen.has(nextKey))continue;
        seen.add(nextKey);
        queue.push({state:prediction.observation,actions:[...item.actions,action],predictedStates:[...item.predictedStates,prediction.observation]});
      }
    }
    return null;
  }
  isRelationalPlanCurrent(plan) {
    return Boolean(plan&&plan.validated&&plan.revision===this.relationalObservationRevision&&
      plan.rootKey===this.currentRelationalKey);
  }
  confirmRelationalPlanStep(plan,stepIndex,actualObservation) {
    if(!this.isRelationalPlanCurrent(plan))return {accepted:false,reason:"stale-plan"};
    if(!Number.isInteger(stepIndex)||stepIndex<1||stepIndex>=plan.predictedStates.length)throw new RangeError("stepIndex must identify a predicted future observation");
    const expectedKey=relationalStateKey(plan.predictedStates[stepIndex]),actualKey=relationalStateKey(actualObservation);
    this.observeRelational(actualObservation);
    if(expectedKey!==actualKey)return {accepted:false,reason:"prediction-mismatch",expectedKey,actualKey,replanRequired:true};
    return {accepted:true,reason:"prediction-confirmed",replanRequired:true};
  }
  observe(observation) {
    const id=observation.worldId??"default";
    for(const cell of observation.visible) this.map.set(cellKey(id,cell.x,cell.y),cell.type);
    const current=cellKey(id,...observation.position);
    if(this.map.get(current)!=="key")this.map.set(current,observation.hasKey?"floor":"start");
  }
  neighbors(position) {
    return ACTIONS.map(action=>{const [dx,dy]=delta[action];return {action,position:[position[0]+dx,position[1]+dy]};});
  }
  stateKey(observation) {
    return JSON.stringify({worldId:observation.worldId??"default",position:observation.position,hasKey:observation.hasKey});
  }
  predict(observation,action) {
    const row=this.transitions.get(this.stateKey(observation)+"|"+action);
    if(row)return {supported:true,next:row.next,count:row.count,uncertainty:1/(1+row.count),source:"episode"};
    const shared=this.sharedModel.predict(observation,action);
    if(!shared.supported)return {supported:false,next:null,count:0,uncertainty:1,source:"none"};
    const [forward,right]=shared.outcome.relativeDelta,[ax,ay]=delta[action],rx=-ay,ry=ax;
    return {supported:true,next:{position:[observation.position[0]+ax*forward+rx*right,observation.position[1]+ay*forward+ry*right],hasKey:shared.outcome.hasKey},count:shared.count,uncertainty:shared.uncertainty,source:"shared"};
  }
  knownPath(start,target,hasKey,worldId="default") {
    const queue=[keyOf(...start)],previous=new Map([[queue[0],null]]),via=new Map(),targetKey=keyOf(...target);
    while(queue.length){
      const current=queue.shift();
      if(current===targetKey){const actions=[];let cursor=current;while(previous.get(cursor)!==null){actions.push(via.get(cursor));cursor=previous.get(cursor);}return actions.reverse();}
      for(const {action,position} of this.neighbors(parseKey(current))){
        const k=keyOf(...position),tile=this.map.get(cellKey(worldId,...position));
        if(!tile||tile==="wall"||(tile==="door"&&!hasKey)||previous.has(k))continue;
        previous.set(k,current);via.set(k,action);queue.push(k);
      }
    }
    return null;
  }
  modelPath(observation,target,{requireKey=false,maxDepth=40}={}) {
    const start={position:[...observation.position],hasKey:observation.hasKey};
    const startKey=JSON.stringify(start),queue=[{state:start,actions:[]}],seen=new Set([startKey]);
    while(queue.length){
      const item=queue.shift();
      if(item.actions.length>0&&same(item.state.position,target)&&(!requireKey||item.state.hasKey))return item;
      if(item.actions.length>=maxDepth)continue;
      const pseudo={...observation,position:item.state.position,hasKey:item.state.hasKey};
      for(const action of ACTIONS){
        // Rollouts require an episode-local transition observed from this exact world state.
        // Shared relational predictions are not future observations.
        const local=this.transitions.get(this.stateKey(pseudo)+"|"+action);
        if(!local)continue;
        const next=local.next,nextKey=JSON.stringify(next);
        if(seen.has(nextKey))continue;
        seen.add(nextKey);queue.push({state:next,actions:[...item.actions,action]});
      }
    }
    return null;
  }
  informationGain(observation,action) {
    const worldId=observation.worldId??"default",prediction=this.predict(observation,action);
    const [dx,dy]=delta[action],candidate=prediction.supported?prediction.next.position:[observation.position[0]+dx,observation.position[1]+dy];
    const unknown=this.neighbors(candidate).filter(n=>!this.map.has(cellKey(worldId,...n.position))).length;
    const targetKnown=this.map.has(cellKey(worldId,...candidate));
    const novelty=1/(1+prediction.count);
    return {score:unknown*10+(targetKnown?0:3)+novelty*2,unknownAdjacent:unknown,modelSupported:prediction.supported,modelUncertainty:prediction.uncertainty};
  }
  chooseAction(observation,{policy="learned"}={}) {
    const {position,hasKey,goal}=observation,worldId=observation.worldId??"default";
    const entries=[...this.map.entries()].filter(([k,v])=>k.startsWith(worldId+"|")&&v==="key");
    const knownKey=entries.length?parseKey(entries[0][0].slice(worldId.length+1)):null;
    if(policy==="learned"){
      const target=hasKey?goal:knownKey;
      if(target){
        const plan=this.modelPath(observation,target,{requireKey:!hasKey});
        if(plan?.actions.length)return {action:plan.actions[0],reason:"learned-model-multi-step",modelHorizon:plan.actions.length,informationGain:this.informationGain(observation,plan.actions[0])};
        // Shared relational predictions are one-step priors, never synthetic future observations.
        const sharedCandidates=ACTIONS.map(action=>{
          const prediction=this.sharedModel.predict(observation,action);
          if(!prediction.supported)return null;
          const [forward,right]=prediction.outcome.relativeDelta,[ax,ay]=delta[action],rx=-ay,ry=ax;
          const next=[position[0]+ax*forward+rx*right,position[1]+ay*forward+ry*right];
          const visible=observation.visible.find(cell=>cell.x===next[0]&&cell.y===next[1]);
          if(visible?.type==="wall"||(visible?.type==="door"&&!hasKey))return null;
          const beforeDistance=Math.abs(target[0]-position[0])+Math.abs(target[1]-position[1]);
          const afterDistance=Math.abs(target[0]-next[0])+Math.abs(target[1]-next[1]);
          const picksKey=!hasKey&&visible?.type==="key";
          return {action,next,score:beforeDistance-afterDistance+(picksKey?100:0)};
        }).filter(candidate=>candidate&&candidate.score>0)
          .sort((a,b)=>b.score-a.score||ACTIONS.indexOf(a.action)-ACTIONS.indexOf(b.action));
        if(sharedCandidates.length)return {action:sharedCandidates[0].action,reason:"shared-model-one-step-prior",modelHorizon:1,informationGain:this.informationGain(observation,sharedCandidates[0].action)};
      }
    }
    if(policy!=="random"&&!hasKey&&knownKey){
      const path=this.knownPath(position,knownKey,hasKey,worldId);
      if(path?.length)return {action:path[0],reason:"map-route-to-key",modelHorizon:0,informationGain:this.informationGain(observation,path[0])};
    }
    if(hasKey){
      const path=this.knownPath(position,goal,true,worldId);
      if(path?.length)return {action:path[0],reason:"map-route-to-goal",modelHorizon:0,informationGain:this.informationGain(observation,path[0])};
    }
    const candidates=this.neighbors(position).filter(n=>{
      const tile=this.map.get(cellKey(worldId,...n.position));
      return tile!=="wall"&&!(tile==="door"&&!hasKey);
    }).map(n=>({...n,...this.informationGain(observation,n.action)}));
    if(!candidates.length)return {action:"up",reason:"no-valid-action",modelHorizon:0,informationGain:{score:0,unknownAdjacent:0}};
    if(policy==="random"){
      const index=(Math.abs(observation.position[0]*31+observation.position[1]*17+(observation.stepIndex??0)*13+(observation.worldSeed??1))%candidates.length);
      return {...candidates[index],reason:"random-exploration",modelHorizon:0};
    }
    if(policy==="shortest-path"){
      const frontier=[];
      for(const [k,tile] of this.map){
        if(!k.startsWith(worldId+"|")||tile==="wall")continue;
        const p=parseKey(k.slice(worldId.length+1)),path=this.knownPath(position,p,hasKey,worldId);
        if(path===null)continue;
        const unknown=this.neighbors(p).filter(n=>!this.map.has(cellKey(worldId,...n.position)));
        if(unknown.length)frontier.push({path,unknown,score:unknown.length*10-path.length});
      }
      frontier.sort((a,b)=>b.score-a.score||a.path.length-b.path.length);
      if(frontier.length){
        const action=frontier[0].path.length?frontier[0].path[0]:frontier[0].unknown[0].action;
        return {action,reason:"shortest-path-frontier",modelHorizon:0,informationGain:this.informationGain(observation,action)};
      }
    }
    candidates.sort((a,b)=>b.score-a.score||ACTIONS.indexOf(a.action)-ACTIONS.indexOf(b.action));
    return {action:candidates[0].action,reason:"maximum-information-gain",modelHorizon:0,
      informationGain:{score:candidates[0].score,unknownAdjacent:candidates[0].unknownAdjacent,modelSupported:candidates[0].modelSupported}};
  }
  learn(before,action,after,episode,step) {
    const prediction=this.predict(before,action),k=this.stateKey(before)+"|"+action,old=this.transitions.get(k);
    const next={position:after.position,hasKey:after.hasKey},consistent=old?same(old.next,next):true;
    if(!this.sharedModel.frozen)this.sharedModel.learn(before,action,after);
    this.transitions.set(k,{next,count:(old?.count??0)+1,consistent:old?old.consistent&&consistent:true});
    const trace={before:{position:before.position,hasKey:before.hasKey},action,prediction,actual:next,
      predictionCorrect:prediction.supported?same(prediction.next,next):null,transitionConsistent:consistent};
    this.insertExperience.run(episode,step,JSON.stringify(trace));return trace;
  }
  persist(){this.saveState.run(JSON.stringify({schemaVersion:4,map:[...this.map],transitions:[...this.transitions],
    sharedModel:this.sharedModel.snapshot(),relationalModel:this.relationalModel.snapshot(),
    currentRelationalKey:this.currentRelationalKey,relationalObservationRevision:this.relationalObservationRevision,episode:this.episode}));}
  runEpisode(world,{maxSteps=100,episode=this.episode+1,policy="learned"}={}) {
    let observation=world.observe(),done=false;const trace=[];this.observe(observation);
    for(let step=0;step<maxSteps&&!done;step++){
      const decision=this.chooseAction({...observation,stepIndex:step,worldSeed:world.seed},{policy});
      const result=world.step(decision.action),after=result.observation;
      const learned=this.learn(observation,decision.action,{...after,done:result.done},episode,step);this.observe(after);
      trace.push({step,decision,learned,reward:result.reward,position:after.position,hasKey:after.hasKey});
      observation=after;done=result.done;
    }
    this.episode=Math.max(this.episode,episode);this.persist();
    const modelDriven=trace.filter(x=>x.decision.reason==="learned-model-multi-step").length;
    const informationGain=trace.reduce((n,x)=>n+(x.decision.informationGain?.score??0),0);
    return {success:done,policy,steps:trace.length,hasKey:observation.hasKey,position:observation.position,
      discoveredCells:[...this.map.keys()].filter(k=>k.startsWith((observation.worldId??"default")+"|")).length,
      learnedTransitions:this.transitions.size,modelDrivenDecisions:modelDriven,totalInformationGain:informationGain,trace};
  }
  freezeSharedModel(){this.sharedModel.freeze();this.persist();return this.sharedModel.snapshot();}
  freezeRelationalModel(){this.relationalModel.freeze();this.persist();return this.relationalModel.snapshot();}
  get experienceCount(){return Number(this.countExperiences.get().n);}
  close(){this.persist();this.db.close();}
}
