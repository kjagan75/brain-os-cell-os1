const parseAction=value=>{
  const split=value.lastIndexOf('|');
  if(split<1)throw new TypeError('Malformed anonymous action schema');
  return {clusterId:value.slice(0,split),actionToken:value.slice(split+1),key:value};
};

export class UnlabelledCompositionalPlanner {
  constructor({representation,causalModel}={}) {
    if(!representation||typeof representation.predict!=='function')throw new TypeError('A learned representation is required');
    if(!causalModel||!Array.isArray(causalModel.effects)||!Array.isArray(causalModel.dependencies))throw new TypeError('A learned causal model is required');
    this.representation=representation;
    this.causalModel=causalModel;
  }
  plan({budget=12}={}) {
    if(!Number.isInteger(budget)||budget<1)return{status:'abstain',reason:'invalid-budget',steps:[]};
    const schemas=new Map();
    for(const effect of this.causalModel.effects)for(const actionType of effect.actionTypes??[]){
      const action=parseAction(actionType);
      if(!schemas.has(action.key))schemas.set(action.key,{...action,effects:[]});
      schemas.get(action.key).effects.push({property:effect.property,from:effect.from,to:effect.to});
    }
    const edges=new Map([...schemas.keys()].map(key=>[key,new Set()]));
    const indegree=new Map([...schemas.keys()].map(key=>[key,0]));
    for(const dependency of this.causalModel.dependencies){
      const target=dependency.action.objectType+'|'+dependency.action.verb;
      if(!schemas.has(target))continue;
      for(const source of dependency.enablingActions??[]){
        const from=source.action;
        if(schemas.has(from)&&from!==target&&!edges.get(from).has(target)){
          edges.get(from).add(target);indegree.set(target,indegree.get(target)+1);
        }
      }
    }
    const ready=[...indegree].filter(([,degree])=>degree===0).map(([key])=>key).sort();
    const ordered=[];
    while(ready.length){
      const key=ready.shift();ordered.push(schemas.get(key));
      for(const next of [...edges.get(key)].sort()){
        indegree.set(next,indegree.get(next)-1);
        if(indegree.get(next)===0){ready.push(next);ready.sort();}
      }
    }
    if(ordered.length!==schemas.size)return{status:'abstain',reason:'causal-cycle',steps:[]};
    if(ordered.length===0)return{status:'abstain',reason:'no-supported-affordances',steps:[]};
    return{status:'ready',steps:ordered.map(item=>({clusterId:item.clusterId,actionToken:item.actionToken,effects:item.effects})),budget};
  }
  execute(task,{budget=12}={}) {
    const plan=this.plan({budget});
    if(plan.status!=='ready')return{success:false,status:'abstain',reason:plan.reason,actions:0,steps:[]};
    let observation=task.observe(),actions=0;
    const completed=[];
    for(const step of plan.steps){
      let applied=false;
      const candidates=observation.objects.filter(object=>this.representation.predict(object.features).clusterId===step.clusterId);
      for(const candidate of candidates){
        if(actions>=budget)return{success:false,status:'budget-exhausted',actions,steps:completed};
        const result=task.step({entityId:candidate.entityId,actionToken:step.actionToken});
        actions++;
        observation=result.observation;
        if(result.changed){applied=true;completed.push({clusterId:step.clusterId,actionToken:step.actionToken,entityId:candidate.entityId});break;}
        if(result.goalReached)return{success:true,status:'solved',actions,steps:completed};
      }
      if(!applied)return{success:false,status:'affordance-not-found',actions,steps:completed};
    }
    return{success:completed.length===plan.steps.length&&observation.objects.length>0&&task.observe().objects.length>0,status:completed.length===plan.steps.length?'planned':'incomplete',actions,steps:completed};
  }
}
