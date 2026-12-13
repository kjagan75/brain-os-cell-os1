import { createHash } from 'node:crypto';

const clone=value=>JSON.parse(JSON.stringify(value));
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function normalizeSensorFeatures(features) {
  if(!Array.isArray(features)||features.length<4||features.some(value=>!Number.isFinite(value))) throw new TypeError('Expected at least four finite sensor channels');
  const mean=features.reduce((sum,value)=>sum+value,0)/features.length;
  const variance=features.reduce((sum,value)=>sum+(value-mean)**2,0)/features.length;
  const scale=Math.sqrt(variance);
  if(scale<1e-8) return null;
  return features.map(value=>(value-mean)/scale);
}

const distance=(a,b)=>Math.sqrt(a.reduce((sum,value,index)=>sum+(value-b[index])**2,0)/a.length);

export class ExperienceRepresentationLearner {
  #clusters=[];
  #seen=new Set();
  #frozen=false;
  #threshold;
  #dimension=null;
  constructor({distanceThreshold=0.55,minClusterSupport=2}={}) {
    if(!(distanceThreshold>0)||!Number.isInteger(minClusterSupport)||minClusterSupport<1) throw new TypeError('Invalid representation learner configuration');
    this.#threshold=distanceThreshold;
    this.minClusterSupport=minClusterSupport;
  }
  observe(observation) {
    if(this.#frozen) throw new Error('Representation is frozen');
    if(!observation||!Array.isArray(observation.objects)) throw new TypeError('Expected an unlabelled sensor observation');
    let added=0;
    for(const object of observation.objects) {
      if(typeof object.entityId!=='string'||!Array.isArray(object.features)) throw new TypeError('Malformed sensor object');
      if(this.#seen.has(object.entityId)) continue;
      const vector=normalizeSensorFeatures(object.features);
      if(!vector) continue;
      if(this.#dimension===null) this.#dimension=vector.length;
      if(vector.length!==this.#dimension) throw new TypeError('Sensor dimensionality changed');
      let best=null,bestDistance=Infinity;
      for(const cluster of this.#clusters) {
        const d=distance(vector,cluster.centroid);
        if(d<bestDistance){bestDistance=d;best=cluster;}
      }
      if(!best||bestDistance>this.#threshold) {
        this.#clusters.push({id:'r'+(this.#clusters.length+1),centroid:[...vector],support:1});
      } else {
        const n=best.support;
        best.centroid=best.centroid.map((value,index)=>(value*n+vector[index])/(n+1));
        best.support++;
      }
      this.#seen.add(object.entityId);
      added++;
    }
    return {added,clusterCount:this.#clusters.length};
  }
  predict(features) {
    let vector;
    try { vector=normalizeSensorFeatures(features); }
    catch { return {clusterId:null,confidence:0,abstain:true}; }
    if(!vector||!this.#clusters.length||vector.length!==this.#dimension) return {clusterId:null,confidence:0,abstain:true};
    const ranked=this.#clusters.map(cluster=>({cluster,d:distance(vector,cluster.centroid)})).sort((a,b)=>a.d-b.d);
    const nearest=ranked[0];
    const supported=nearest.cluster.support>=this.minClusterSupport;
    const accepted=nearest.d<=this.#threshold&&supported;
    const margin=ranked.length>1?Math.max(0,ranked[1].d-nearest.d):this.#threshold-nearest.d;
    return {clusterId:accepted?nearest.cluster.id:null,confidence:accepted?Math.max(0,Math.min(1,(1-nearest.d/this.#threshold)*0.7+Math.min(0.3,margin))):0,abstain:!accepted,distance:nearest.d};
  }
  freeze() { this.#frozen=true; return this.snapshot(); }
  snapshot() { return {version:1,threshold:this.#threshold,minClusterSupport:this.minClusterSupport,dimension:this.#dimension,clusters:clone(this.#clusters),seen:[...this.#seen].sort(),frozen:this.#frozen}; }
  hash() { return digest(this.snapshot()); }
  get stats() { return {clusterCount:this.#clusters.length,observations:this.#seen.size,frozen:this.#frozen,clusterSupports:this.#clusters.map(cluster=>cluster.support)}; }
  static restore(snapshot) {
    if(!snapshot||snapshot.version!==1||!Array.isArray(snapshot.clusters)||!Array.isArray(snapshot.seen)) throw new TypeError('Invalid representation snapshot');
    const learner=new ExperienceRepresentationLearner({distanceThreshold:snapshot.threshold,minClusterSupport:snapshot.minClusterSupport});
    learner.#dimension=snapshot.dimension;
    learner.#clusters=clone(snapshot.clusters);
    learner.#seen=new Set(snapshot.seen);
    learner.#frozen=Boolean(snapshot.frozen);
    return learner;
  }
}
