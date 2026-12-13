const clone=x=>JSON.parse(JSON.stringify(x));
const makeEntity=(id,type,attributes)=>({id,type,attributes});
export function createHiddenRuleEnvironment(family,layoutId=0,{initialPlateOccupied=false}={}){
  if(!["key","switch","pressure","blocker"].includes(family))throw new RangeError("unknown private environment family");
  const n=Number(layoutId);
  if(!Number.isInteger(n)||n<0)throw new TypeError("layoutId must be non-negative");
  const entities=[makeEntity("door","door",{open:false,position:[3+n,0]})];
  if(family==="key")entities.push(makeEntity("object-1","key",{collected:false,position:[1+n,0]}));
  if(family==="switch")entities.push(makeEntity("object-1","switch",{active:false,position:[1+n,0]}));
  if(family==="pressure")entities.push(makeEntity("object-1","pressure-plate",{occupied:false,position:[2+n,0]}));
  if(family==="blocker")entities.push(makeEntity("object-1","movable-blocker",{position:[2+n,0]}));
  if(family==="pressure"&&initialPlateOccupied){entities.find(e=>e.type==="pressure-plate").attributes.occupied=true;entities.find(e=>e.type==="door").attributes.open=true;}
  const state={agent:{position:[0,0]},goal:{position:[4+n,0]},entities,terminal:false};
  const pathCell=[2+n,0];
  const canReach=()=>{
    const door=state.entities.find(e=>e.type==="door");
    const plate=state.entities.find(e=>e.type==="pressure-plate");
    const blocker=state.entities.find(e=>e.type==="movable-blocker");
    return Boolean(door?.attributes.open||plate?.attributes.occupied||(blocker&&JSON.stringify(blocker.attributes.position)!==JSON.stringify(pathCell)));
  };
  return {
    observe(){return clone(state);},
    step(action){
      if(state.terminal)return {observation:clone(state),reward:0,done:true,changed:false};
      let changed=false;
      if(action==="move-to-goal"&&canReach()){
        state.agent.position=[...state.goal.position];state.terminal=true;changed=true;
      } else if(typeof action==="object"&&action&&typeof action.targetId==="string"){
        const target=state.entities.find(e=>e.id===action.targetId);
        if(target){
          const a=target.attributes;
          if(action.verb==="interact"&&target.type==="key"&&!a.collected){
            a.collected=true;state.entities.find(e=>e.type==="door").attributes.open=true;changed=true;
          } else if(action.verb==="interact"&&target.type==="switch"&&!a.active){
            a.active=true;state.entities.find(e=>e.type==="door").attributes.open=true;changed=true;
          } else if(action.verb==="occupy"&&target.type==="pressure-plate"&&!a.occupied){
            a.occupied=true;state.entities.find(e=>e.type==="door").attributes.open=true;changed=true;
          } else if(action.verb==="leave"&&target.type==="pressure-plate"&&a.occupied){
            a.occupied=false;state.entities.find(e=>e.type==="door").attributes.open=false;changed=true;
          } else if(action.verb==="push"&&target.type==="movable-blocker"&&JSON.stringify(a.position)===JSON.stringify(pathCell)){
            a.position=[pathCell[0],pathCell[1]+1];changed=true;
          }
        }
      }
      return {observation:clone(state),reward:state.terminal?1:0,done:state.terminal,changed};
    }
  };
}
export function candidateInterventions(observation){
  const actions=[];
  for(const entity of observation.entities){
    for(const verb of ["interact","occupy","push","leave"])actions.push({verb,targetId:entity.id});
  }
  return actions;
}
export function observationDelta(before,after){
  const b=new Map(before.entities.map(e=>[e.id,e])),out=[];
  for(const a of after.entities){
    const old=b.get(a.id);
    if(old&&JSON.stringify(old.attributes)!==JSON.stringify(a.attributes)){
      for(const property of Object.keys(a.attributes)){
        if(JSON.stringify(old.attributes[property])!==JSON.stringify(a.attributes[property]))
          out.push({entityType:a.type,property,before:old.attributes[property]??null,after:a.attributes[property]??null});
      }
    }
  }
  return out;
}
