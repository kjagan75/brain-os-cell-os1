import { CausalDependencyLearner } from './causal-dependency-learner.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const stateObject=state=>Object.fromEntries(state.map((value,index)=>['s'+index,value]));
const changedFields=(before,after)=>Object.keys({...before,...after}).filter(key=>before[key]!==after[key]).map(property=>({property,from:before[property],to:after[property]}));

export class UnlabelledCausalExperience {
  constructor({representation,minEpisodesPerCell=2,maxConjunctionSize=3}={}) {
    if(!representation||typeof representation.predict!=='function') throw new TypeError('A frozen experience representation is required');
    this.representation=representation;
    this.learner=new CausalDependencyLearner({minEpisodesPerCell,maxConjunctionSize});
    this.records=[];
    this.frozen=false;
  }
  observeIntervention({beforeObservation,action,result,episodeId}) {
    if(this.frozen) throw new Error('Causal experience is frozen');
    if(!beforeObservation?.objects||!result?.observation?.objects||!action?.entityId||!action?.actionToken||episodeId==null) throw new TypeError('Incomplete unlabelled intervention');
    const before=beforeObservation.objects.find(item=>item.entityId===action.entityId);
    const after=result.observation.objects.find(item=>item.entityId===action.entityId);
    if(!before||!after) throw new TypeError('Intervention target is absent from observation');
    const targetRepresentation=this.representation.predict(before.features);
    if(targetRepresentation.abstain) return false;
    const context=beforeObservation.objects.map(object=>{
      const representation=this.representation.predict(object.features);
      if(representation.abstain) return null;
      return {entityId:object.entityId,type:representation.clusterId,node:object.node,state:stateObject(object.state)};
    }).filter(Boolean);
    const beforeState=stateObject(before.state),afterState=stateObject(after.state);
    const changes=changedFields(beforeState,afterState).map(change=>({objectType:targetRepresentation.clusterId,...change}));
    const record={
      episodeId:String(episodeId),entityId:before.entityId,objectType:targetRepresentation.clusterId,
      targetNode:before.node,verb:action.actionToken,targetState:beforeState,
      context,changes,changed:Boolean(result.changed)
    };
    this.records.push(record);
    this.learner.ingest([record]);
    return true;
  }
  infer(){return this.learner.infer();}
  freeze(){
    this.frozen=true;
    return Object.freeze({schemaVersion:1,records:clone(this.records),model:this.learner.freeze()});
  }
  static restore(snapshot,representation) {
    if(snapshot?.schemaVersion!==1||!Array.isArray(snapshot.records)) throw new TypeError('Invalid unlabelled causal snapshot');
    const instance=new UnlabelledCausalExperience({representation});
    instance.records=clone(snapshot.records);
    instance.learner.ingest(instance.records);
    instance.learner.freeze();
    instance.frozen=true;
    return instance;
  }
}
