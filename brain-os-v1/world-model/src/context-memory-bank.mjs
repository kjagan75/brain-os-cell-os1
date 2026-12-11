const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function orthonormalize(vectors){const out=[];for(const source of vectors){let v=source.slice();for(const b of out){const d=dot(v,b);v=v.map((x,i)=>x-d*b[i])}const n=Math.sqrt(dot(v,v));if(n>1e-10)out.push(v.map(x=>x/n))}return out}
export class ContextMemoryBank{
 constructor({slowPca,slowReadout,errorThreshold,maxContexts=3,emaRate=.12,createAfter=12,fastRepresentationRate=.02,fastMeanRate=.04,fastReadoutRate=.16}){
  this.inputSize=slowPca.mean.length;this.slowMean=slowPca.mean.slice();this.slowComponents=slowPca.components.map(v=>v.slice());this.slowReadout=slowReadout;this.errorThreshold=errorThreshold;this.maxContexts=maxContexts;this.emaRate=emaRate;this.createAfter=createAfter;this.fastRepresentationRate=fastRepresentationRate;this.fastMeanRate=fastMeanRate;this.fastReadoutRate=fastReadoutRate;
  this.contexts=[this.makeContext(0,slowPca)];this.activeContextId=0;this.errorEma=0;this.highErrorRun=0;this.predictions=0;this.updates=0;this.createdContexts=0;this.selectionChanges=0;this.retainedObservationCount=0;this.lastScores={};
 }
 makeContext(id,pca){return {id,mean:pca.mean.slice(),components:pca.components.map(v=>v.slice()),weights:Array.from({length:this.inputSize},()=>Array(pca.components.length+4).fill(0)),errorEma:null,observations:0,updates:0}}
 project(x,mean,components){const d=x.map((v,i)=>v-mean[i]);return components.map(c=>dot(c,d))}
 basePrediction(x,u){const a=Array.isArray(u)?u:[u];return this.slowReadout.predict([...this.project(x,this.slowMean,this.slowComponents),...a])}
 contextPrediction(context,x,u){const base=this.basePrediction(x,u);if(context.id===0)return base;const z=this.project(x,context.mean,context.components),a=Array.isArray(u)?u:[u],features=[...z,...a,1];return base.map((v,i)=>v+dot(context.weights[i],features))}
 predict(x,u){const context=this.contexts.find(c=>c.id===this.activeContextId)||this.contexts[0];return this.contextPrediction(context,x,u)}
 errorScore(prediction,target){let sum=0,scale=0;for(let i=0;i<target.length;i++){sum+=(prediction[i]-target[i])**2;scale+=target[i]**2}return Math.sqrt(sum/target.length)/Math.max(Math.sqrt(scale/target.length),1e-6)}
 observe(row){
  const predictions=this.contexts.map(c=>({id:c.id,p:this.contextPrediction(c,row.x,row.u)}));
  const active=predictions.find(p=>p.id===this.activeContextId)||predictions[0],score=this.errorScore(active.p,row.y);
  this.errorEma=this.predictions===0?score:this.emaRate*score+(1-this.emaRate)*this.errorEma;this.predictions++;
  const scores=[];
  for(const item of predictions){const c=this.contexts.find(v=>v.id===item.id),e=this.errorScore(item.p,row.y);c.errorEma=c.errorEma===null?e:this.emaRate*e+(1-this.emaRate)*c.errorEma;c.observations++;scores.push({id:c.id,error:e,ema:c.errorEma})}
  const chosen=this.contexts.reduce((best,c)=>c.errorEma!==null&&(best===null||c.errorEma<best.errorEma)?c:best,null)||this.contexts[0];
  const before=this.activeContextId;this.activeContextId=chosen.id;if(before!==chosen.id)this.selectionChanges++;
  const activeScore=scores.find(s=>s.id===active.id)?.error??score;
  if(activeScore>this.errorThreshold)this.highErrorRun++;else this.highErrorRun=Math.max(0,this.highErrorRun-1);
  let created=false;
  if(this.highErrorRun>=this.createAfter&&this.contexts.length<this.maxContexts){const id=this.contexts.length,source=this.contexts[0];const context=this.makeContext(id,{mean:source.mean,components:source.components});context.errorEma=this.contexts[0].errorEma;this.contexts.push(context);this.activeContextId=id;this.createdContexts++;this.highErrorRun=0;created=true}
  const selected=this.contexts.find(c=>c.id===this.activeContextId);
  const gateOpen=this.errorEma>this.errorThreshold;
  if(gateOpen&&selected.id!==0){this.updateContext(selected,row);selected.updates++}
  this.updates++;
  return {prediction:active.p,error:score,errorEma:this.errorEma,activeBefore:active.id,selectedContext:this.activeContextId,gateOpen,created,contextScores:scores};
 }
 updateContext(context,row){
  const oldMean=context.mean.slice();for(let i=0;i<this.inputSize;i++)context.mean[i]+=this.fastMeanRate*(row.x[i]-context.mean[i]);
  const centered=row.x.map((v,i)=>v-oldMean[i]),scores=context.components.map(c=>dot(c,centered));
  const moved=context.components.map((c,k)=>c.map((v,i)=>v+this.fastRepresentationRate*(centered[i]*scores[k]-scores[k]*scores[k]*v)));
  const basis=orthonormalize(moved);if(basis.length===context.components.length)context.components=basis;
  const z=this.project(row.x,context.mean,context.components),a=Array.isArray(row.u)?row.u:[row.u],features=[...z,...a,1],rate=this.fastReadoutRate/(1+dot(features,features)),base=this.basePrediction(row.x,row.u);
  for(let o=0;o<this.inputSize;o++){const residual=row.y[o]-base[o],prediction=dot(context.weights[o],features),scale=rate*(residual-prediction);for(let j=0;j<features.length;j++)context.weights[o][j]+=scale*features[j]}
 }
 get contextCount(){return this.contexts.length}
 get memoryParameterCount(){return this.contexts.reduce((s,c)=>s+c.weights.reduce((n,w)=>n+w.length,0)+c.mean.length+c.components.reduce((n,v)=>n+v.length,0),0)}
}
