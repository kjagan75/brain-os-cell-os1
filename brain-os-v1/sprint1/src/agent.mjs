import { DatabaseSync } from "node:sqlite";
import { IncrementalPca } from "../../world-model/src/incremental-representation.mjs";
import { ACTIONS, createEpisode } from "./world.mjs";
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const distance2=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0);
const features=(z,a)=>[1,z[0],z[1],a,z[0]*a,z[1]*a];

export class OnlineLatentDynamics {
  constructor(s={}) {
    this.weights=s.weights?.map(r=>[...r])??[Array(6).fill(0),Array(6).fill(0)];
    if(this.weights.length!==2||this.weights.some(r=>r.length!==6)) throw new Error("invalid two-factor dynamics model");
    this.rate=s.rate??0.22; this.updates=s.updates??0; this.errorCount=s.errorCount??0;
    this.errorMean=s.errorMean?[...s.errorMean]:[0,0]; this.errorM2=s.errorM2?[...s.errorM2]:[0,0];
  }
  predict(z,a) {
    const f=features(z,a), mean=this.weights.map(r=>dot(r,f));
    const variance=this.errorCount>1?this.errorM2.map(v=>Math.max(0.0001,v/(this.errorCount-1))):[0.05,0.05];
    return {mean,variance};
  }
  learn(z,a,nextZ) {
    const f=features(z,a), before=this.predict(z,a), error=nextZ.map((v,i)=>v-before.mean[i]), norm=1+dot(f,f);
    for(let o=0;o<2;o++) for(let i=0;i<f.length;i++) this.weights[o][i]+=this.rate*error[o]*f[i]/norm;
    this.errorCount++;
    for(let i=0;i<2;i++){const d=error[i]-this.errorMean[i];this.errorMean[i]+=d/this.errorCount;this.errorM2[i]+=d*(error[i]-this.errorMean[i]);}
    this.updates++;
    return {prediction:before.mean,error};
  }
  toJSON(){return {weights:this.weights,rate:this.rate,updates:this.updates,errorCount:this.errorCount,errorMean:this.errorMean,errorM2:this.errorM2};}
}
function pcaJSON(p){return {inputSize:p.inputSize,maxComponents:p.maxComponents,energy:p.energy,mean:p.mean,m2:p.m2,count:p.count,components:p.components,eigenvalues:p.eigenvalues,componentCount:p.componentCount,explainedVariance:p.explainedVariance,finalized:p.finalized};}
function restorePca(s){const p=new IncrementalPca(s.inputSize,{maxComponents:s.maxComponents,energy:s.energy});Object.assign(p,s);if(!p.finalized||p.componentCount!==2)throw new Error("persisted representation is incomplete");return p;}

export class Sprint1Memory {
  constructor(path) {
    this.db=new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS sprint1_state(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sprint1_experiences(id INTEGER PRIMARY KEY AUTOINCREMENT,episode INTEGER NOT NULL,phase TEXT NOT NULL,payload TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS sprint1_experiences_episode ON sprint1_experiences(episode,id);`);
    this.insert=this.db.prepare("INSERT INTO sprint1_experiences(episode,phase,payload) VALUES(?,?,?)");
    this.save=this.db.prepare("INSERT INTO sprint1_state(id,payload) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload");
    this.load=this.db.prepare("SELECT payload FROM sprint1_state WHERE id=1");
    this.count=this.db.prepare("SELECT COUNT(*) AS count FROM sprint1_experiences");
    this.recent=this.db.prepare("SELECT id,payload FROM sprint1_experiences ORDER BY id DESC LIMIT 500");
  }
  loadState(){const r=this.load.get();return r?JSON.parse(r.payload):null;}
  commitExperience({episode,phase,trace,snapshot}) {
    this.db.exec("BEGIN IMMEDIATE");
    try {const r=this.insert.run(episode,phase,JSON.stringify(trace));this.save.run(JSON.stringify(snapshot));this.db.exec("COMMIT");return Number(r.lastInsertRowid);}
    catch(e){this.db.exec("ROLLBACK");throw e;}
  }
  retrieveSimilar(z,a,limit=3) {
    return this.recent.all().map(row=>{const e=JSON.parse(row.payload);return {id:Number(row.id),distance:distance2(z,e.z)+0.15*(a-e.action)**2,phase:e.phase};})
      .sort((a,b)=>a.distance-b.distance||a.id-b.id).slice(0,limit);
  }
  get experienceCount(){return Number(this.count.get().count);}
  close(){this.db.close();}
}

export class Sprint1Agent {
  constructor(path){this.memory=new Sprint1Memory(path);this.pca=null;this.model=null;this.episodeCount=0;}
  restore(){const s=this.memory.loadState();if(!s)return false;this.pca=restorePca(s.representation);this.model=new OnlineLatentDynamics(s.model);this.episodeCount=s.episodeCount??0;return true;}
  encode(observation){if(!this.pca)throw new Error("representation has not been learned");return this.pca.transform(observation);}
  snapshot(){return {schemaVersion:1,representation:pcaJSON(this.pca),model:this.model.toJSON(),episodeCount:this.episodeCount};}
  bootstrap(transitions) {
    if(!Array.isArray(transitions)||transitions.length<20)throw new Error("at least 20 bootstrap transitions are required");
    const rows=transitions.flatMap(r=>[r.observation,r.nextObservation]).map(x=>({x}));
    this.pca=new IncrementalPca(4,{maxComponents:2,energy:0.98}).fit(rows);
    if(this.pca.componentCount!==2)throw new Error("bootstrap data did not support two latent factors");
    this.model=new OnlineLatentDynamics();
    transitions.forEach((r,i)=>this.learnTransition(r.observation,r.action,r.nextObservation,{episode:0,phase:"bootstrap",step:i}));
  }
  learnTransition(observation,action,nextObservation,{episode,phase,step}) {
    const z=this.encode(observation),nextZ=this.encode(nextObservation),related=this.memory.retrieveSimilar(z,action);
    const predicted=this.model.predict(z,action),update=this.model.learn(z,action,nextZ);
    const trace={phase,step,observation,z,retrievedExperienceIds:related.map(x=>x.id),action,predictedNext:predicted.mean,predictiveVariance:predicted.variance,actualNext:nextObservation,nextZ,predictionError:update.error,modelUpdate:this.model.updates};
    const id=this.memory.commitExperience({episode,phase,trace,snapshot:this.snapshot()});
    return {id,trace};
  }
  chooseAction(observation,goalZ,{uncertaintyWeight=0.015}={}) {
    const z=this.encode(observation);
    const candidates=ACTIONS.map(action=>{const p=this.model.predict(z,action),goalCost=distance2(p.mean,goalZ),uncertainty=p.variance.reduce((s,v)=>s+v,0);return {action,predictedNext:p.mean,uncertainty,score:goalCost+uncertaintyWeight*uncertainty};})
      .sort((a,b)=>a.score-b.score||Math.abs(a.action)-Math.abs(b.action));
    return {...candidates[0],candidatesEvaluated:candidates.length};
  }
  runEpisode({seed,episode,steps=30,goalObservation,phase="online"}) {
    const env=createEpisode(seed),goalZ=this.encode(goalObservation);let observation=env.observe();const traces=[];
    for(let step=0;step<steps;step++){const choice=this.chooseAction(observation,goalZ),next=env.step(choice.action),learned=this.learnTransition(observation,choice.action,next,{episode,phase,step});traces.push({...learned.trace,experienceId:learned.id,selectedAction:choice.action,actionScore:choice.score,candidatesEvaluated:choice.candidatesEvaluated});observation=next;}
    this.episodeCount=Math.max(this.episodeCount,episode+1);this.memory.save.run(JSON.stringify(this.snapshot()));return traces;
  }
  close(){this.memory.close();}
}
export function evaluatePredictionError(agent,{seed=9001,steps=100}={}) {
  const env=createEpisode(seed);let observation=env.observe(),modelError=0,persistenceError=0;
  for(let i=0;i<steps;i++){const action=ACTIONS[(i*3+1)%ACTIONS.length],actual=env.step(action),z=agent.encode(observation),nextZ=agent.encode(actual),prediction=agent.model.predict(z,action).mean;
    modelError+=prediction.reduce((s,v,j)=>s+Math.abs(v-nextZ[j]),0)/2;persistenceError+=nextZ.reduce((s,v,j)=>s+Math.abs(v-z[j]),0)/2;observation=actual;}
  return {modelMae:modelError/steps,persistenceMae:persistenceError/steps,samples:steps};
}
export function evaluateGoalPolicy(agent,{seed,steps=35,goalObservation}) {
  const env=createEpisode(seed),goal=agent.encode(goalObservation);let observation=env.observe(),initial=Math.sqrt(distance2(agent.encode(observation),goal));
  for(let i=0;i<steps;i++)observation=env.step(agent.chooseAction(observation,goal).action);
  return {initialDistance:initial,finalDistance:Math.sqrt(distance2(agent.encode(observation),goal))};
}
export function evaluateRandomPolicy(agent,{seed,steps=35,goalObservation}) {
  const env=createEpisode(seed),goal=agent.encode(goalObservation);let observation=env.observe(),initial=Math.sqrt(distance2(agent.encode(observation),goal));
  for(let i=0;i<steps;i++)observation=env.step(ACTIONS[(seed+i*7)%ACTIONS.length]);
  return {initialDistance:initial,finalDistance:Math.sqrt(distance2(agent.encode(observation),goal))};
}
