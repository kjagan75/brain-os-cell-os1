import {IncrementalPca} from '../../world-model/src/incremental-representation.mjs';
import {LinearDynamics,inversePca} from './dynamics.mjs';
import {E2E4Memory} from './memory.mjs';
export class E2E4Agent{
 constructor(databasePath){
  this.memory=new E2E4Memory(databasePath);this.pca=null;this.model=null;
  const saved=this.memory.loadModel();if(saved)this.restore(saved);
 }
 restore(saved){
  const pca=new IncrementalPca(saved.pca.mean.length,{energy:.97,maxComponents:saved.pca.mean.length});
  pca.mean=saved.pca.mean.slice();pca.components=saved.pca.components.map(v=>v.slice());pca.componentCount=pca.components.length;
  pca.explainedVariance=saved.pca.explainedVariance;pca.finalized=true;pca.count=saved.pca.observationCount;
  this.pca=pca;this.model=new LinearDynamics(saved.model.stateSize,saved.model.actionSize,saved.model);
 }
 fit(transitions,{epochs=16}={}){
  if(this.model)throw new Error('model already exists; continue learning instead of refitting');
  if(!Array.isArray(transitions)||transitions.length<20)throw new Error('at least 20 training transitions are required');
  const pca=new IncrementalPca(transitions[0].x.length,{energy:.97,maxComponents:transitions[0].x.length});
  for(const row of transitions){pca.update({x:row.x});pca.update({x:row.y});}
  pca.finalize();
  const model=new LinearDynamics(pca.componentCount,transitions[0].action.length);
  for(let epoch=0;epoch<epochs;epoch++)for(const row of transitions)model.learn(pca.transform(row.x),row.action,pca.transform(row.y));
  this.pca=pca;this.model=model;
  for(const row of transitions)this.memory.record({kind:'training',...row});
  this.save();return this.summary();
 }
 predictLatent(observation,action){this.assertReady();return this.model.predict(this.pca.transform(observation),action);}
 predictNextObservation(observation,action){return inversePca(this.pca,this.predictLatent(observation,action));}
 chooseAction(observation,goalObservation,actions){
  this.assertReady();const goal=this.pca.transform(goalObservation),candidates=actions||Array.from({length:9},(_,i)=>[(i%3)-1,Math.floor(i/3)-1]);
  return candidates.map(action=>({action:action.slice(),predicted:this.predictLatent(observation,action)}))
   .map(candidate=>({...candidate,distance:Math.sqrt(candidate.predicted.reduce((s,v,i)=>s+(v-goal[i])**2,0))}))
   .sort((a,b)=>a.distance-b.distance)[0].action;
 }
 learn(transition){
  this.assertReady();const x=this.pca.transform(transition.x),target=this.pca.transform(transition.y),before=this.model.predict(x,transition.action);
  const error=Math.sqrt(before.reduce((s,v,i)=>s+(v-target[i])**2,0));
  this.model.learn(x,transition.action,target);
  this.memory.record({kind:'online',...transition,predictionError:error});this.save();return error;
 }
 save(){this.assertReady();this.memory.saveModel({pca:{mean:this.pca.mean,components:this.pca.components,explainedVariance:this.pca.explainedVariance,observationCount:this.pca.count},model:this.model.toJSON()});}
 summary(){this.assertReady();return{sensorCount:this.pca.inputSize,discoveredComponents:this.pca.componentCount,explainedVariance:this.pca.explainedVariance,modelParameters:this.model.parameterCount,modelUpdates:this.model.updates,persistedExperiences:this.memory.experienceCount};}
 assertReady(){if(!this.pca||!this.model)throw new Error('fit the representation and dynamics model first');}
 close(){this.memory.close();}
}
