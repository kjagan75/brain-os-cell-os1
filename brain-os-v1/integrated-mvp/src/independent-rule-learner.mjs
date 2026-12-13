import {candidateInterventions,observationDelta} from "./independent-rule-environment.mjs";
const clone=x=>JSON.parse(JSON.stringify(x));
const key=(type,verb)=>type+"|"+verb;
export class IndependentRuleLearner{
  constructor(snapshot=null){
    this.schemas=new Map(snapshot?.schemas??[]);
    this.frozen=Boolean(snapshot?.frozen);
    this.discoveryEvidence=snapshot?.discoveryEvidence??0;
  }
  discover(environment,{maxInterventions=24}={}){
    if(this.frozen)throw new Error("learner is frozen");
    let observation=environment.observe(),used=0;
    for(const action of candidateInterventions(observation)){
      if(used>=maxInterventions)break;
      const before=observation,result=environment.step(action);used++;
      observation=result.observation;
      const effects=observationDelta(before,observation);
      if(!effects.length)continue;
      const target=before.entities.find(e=>e.id===action.targetId);
      const enabling=environment.step("move-to-goal");
      used++;
      if(enabling.done){
        const schemaKey=key(target.type,action.verb);
        const old=this.schemas.get(schemaKey);
        const evidence={entityType:target.type,verb:action.verb,effects,goalVerified:true};
        this.schemas.set(schemaKey,{entityType:target.type,verb:action.verb,effects:old?.effects??effects,
          observations:(old?.observations??0)+1,goalVerifiedCount:(old?.goalVerifiedCount??0)+1});
        this.discoveryEvidence++;
        return {discovered:true,schemaKey,evidence,interventions:used,observation};
      }
      // A state-changing action that did not enable the goal is retained as a causal
      // observation but is not promoted to a reusable goal-enabling rule.
    }
    return {discovered:false,interventions:used,observation};
  }
  solve(environment,{maxActions=2}={}){
    const initial=environment.observe();
    for(const entity of initial.entities){
      for(const [schemaKey,schema] of this.schemas){
        if(schema.entityType!==entity.type||schema.goalVerifiedCount<1)continue;
        if(maxActions<2)return {success:false,actions:[],reason:"budget-too-small"};
        const first=environment.step({verb:schema.verb,targetId:entity.id});
        const second=environment.step("move-to-goal");
        return {success:second.done,actions:[schema.verb+"("+entity.type+")","move-to-goal"],
          predictions:schema.effects,observed:second.observation,reason:second.done?"transferred-schema":"schema-failed"};
      }
    }
    return {success:false,actions:[],reason:"no-applicable-discovered-schema"};
  }
  freeze(){this.frozen=true;return this.snapshot();}
  snapshot(){return {schemaVersion:1,frozen:this.frozen,discoveryEvidence:this.discoveryEvidence,
    schemas:[...this.schemas].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,clone(v)])};}
  static restore(snapshot){if(snapshot?.schemaVersion!==1||!Array.isArray(snapshot.schemas))throw new TypeError("invalid learner snapshot");return new IndependentRuleLearner(snapshot);}
  get schemaCount(){return this.schemas.size;}
}
