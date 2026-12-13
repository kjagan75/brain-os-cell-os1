import { encodeRelationalObservation, relationalStateKey } from "./relational-world-model.mjs";

export const RULE_FAMILIES = Object.freeze({
  key: Object.freeze({ id:"key-opens-door", actions:["interact","advance"] }),
  switch: Object.freeze({ id:"switch-opens-door", actions:["interact","advance"] }),
  pressure: Object.freeze({ id:"pressure-plate-controls-door", actions:["occupy-plate","advance","leave-plate"] }),
  blocker: Object.freeze({ id:"movable-blocker", actions:["push-blocker","advance"] })
});

const entity=(id,type,attributes={})=>({id,type,attributes});
function makeObservation(family,phase,layout){
  const entities=[entity("agent","agent",{position:layout.agent}),entity("goal","goal",{position:layout.goal})];
  const relations=[];
  const constraints=[];
  let environment={phase};
  if(family==="key"){
    entities.push(entity("key","key",{position:layout.key,collected:phase!=="locked"}),entity("door","door",{position:layout.door,open:phase==="open"}));
    relations.push({type:"unlocks",from:"key",to:"door"});
    constraints.push({type:"requires-collected-key",subject:"door",attributes:{satisfied:phase==="open"}});
    environment={phase,hasKey:phase!=="locked",doorOpen:phase==="open"};
  } else if(family==="switch"){
    entities.push(entity("switch","switch",{position:layout.switch,active:phase==="open"}),entity("door","door",{position:layout.door,open:phase==="open"}));
    relations.push({type:"controls",from:"switch",to:"door"});
    constraints.push({type:"switch-must-be-active",subject:"door",attributes:{satisfied:phase==="open"}});
    environment={phase,switchActive:phase==="open",doorOpen:phase==="open"};
  } else if(family==="pressure"){
    entities.push(entity("plate","pressure-plate",{position:layout.plate,occupied:phase==="occupied"}),entity("door","door",{position:layout.door,open:phase==="occupied"}));
    relations.push({type:"holds-open-while-occupied",from:"plate",to:"door"});
    constraints.push({type:"plate-occupancy-required",subject:"door",attributes:{satisfied:phase==="occupied"}});
    environment={phase,plateOccupied:phase==="occupied",doorOpen:phase==="occupied"};
  } else if(family==="blocker"){
    entities.push(entity("blocker","movable-blocker",{position:phase==="blocked"?layout.blocker:layout.displaced,displaced:phase==="clear"}));
    relations.push({type:"blocks-path-to",from:"blocker",to:"goal"});
    constraints.push({type:"path-must-be-clear",subject:"goal",attributes:{satisfied:phase==="clear"}});
    environment={phase,pathClear:phase==="clear"};
  } else throw new RangeError("unknown rule family: "+family);
  return encodeRelationalObservation({entities,relations,constraints,environment});
}
export function createRuleTask(family,layoutId=0){
  if(!RULE_FAMILIES[family])throw new RangeError("unknown rule family: "+family);
  const n=Number(layoutId);
  if(!Number.isInteger(n)||n<0)throw new TypeError("layoutId must be a non-negative integer");
  const offset=n%7;
  const layout={agent:[0,0],goal:[4+offset,0],key:[1+offset,0],switch:[1+offset,0],plate:[2+offset,0],door:[3+offset,0],blocker:[2+offset,0],displaced:[2+offset,1]};
  const taskSignature=JSON.stringify({family,layoutId:n,layout,rule:RULE_FAMILIES[family].id});
  return {family,layoutId:n,taskSignature,initial:makeObservation(family,"locked"===family?"locked":family==="blocker"?"blocked":family==="pressure"?"clear":"inactive",layout),layout};
}
export function transitionRuleTask(task,observation,action){
  const phase=observation.environment.phase;
  let next;
  if(task.family==="key"){
    if(action==="interact"&&phase==="locked")next=makeObservation("key","open",task.layout);
    else if(action==="advance"&&phase==="open")next=makeObservation("key","goal",task.layout);
  } else if(task.family==="switch"){
    if(action==="interact"&&phase==="inactive")next=makeObservation("switch","open",task.layout);
    else if(action==="advance"&&phase==="open")next=makeObservation("switch","goal",task.layout);
  } else if(task.family==="pressure"){
    if(action==="occupy-plate"&&phase==="clear")next=makeObservation("pressure","occupied",task.layout);
    else if(action==="leave-plate"&&phase==="occupied")next=makeObservation("pressure","clear",task.layout);
    else if(action==="advance"&&phase==="occupied")next=makeObservation("pressure","goal",task.layout);
  } else if(task.family==="blocker"){
    if(action==="push-blocker"&&phase==="blocked")next=makeObservation("blocker","clear",task.layout);
    else if(action==="advance"&&phase==="clear")next=makeObservation("blocker","goal",task.layout);
  }
  return next??null;
}
export function solveRuleTask(task){
  let state=task.initial;
  const actions=task.family==="key"||task.family==="switch"?["interact","advance"]:
    task.family==="pressure"?["occupy-plate","advance"]:["push-blocker","advance"];
  const trace=[state];
  for(const action of actions){const next=transitionRuleTask(task,state,action);if(!next)return {success:false,actions:[],trace};state=next;trace.push(state);}
  return {success:state.environment.phase==="goal",actions,trace,terminalKey:relationalStateKey(state)};
}
