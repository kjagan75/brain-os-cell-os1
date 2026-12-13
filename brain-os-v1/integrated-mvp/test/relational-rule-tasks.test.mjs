import test from "node:test";
import assert from "node:assert/strict";
import { RULE_FAMILIES,createRuleTask,transitionRuleTask,solveRuleTask } from "../src/relational-rule-tasks.mjs";

test("all four rule families encode distinct object relationships and constraints",()=>{
 const tasks=Object.keys(RULE_FAMILIES).map(f=>createRuleTask(f,0));
 assert.equal(new Set(tasks.map(t=>t.initial.entities.map(e=>e.type).sort().join("|"))).size,4);
 assert.ok(tasks.every(t=>t.initial.relations.length>0&&t.initial.constraints.length>0));
});
test("key rule requires collected key before door opens",()=>{
 const t=createRuleTask("key",0);
 assert.equal(transitionRuleTask(t,t.initial,"advance"),null);
 const opened=transitionRuleTask(t,t.initial,"interact");
 assert.equal(opened.environment.doorOpen,true);
 assert.equal(transitionRuleTask(t,opened,"advance").environment.phase,"goal");
});
test("switch rule requires activating the controlling switch",()=>{
 const t=createRuleTask("switch",1);
 assert.equal(transitionRuleTask(t,t.initial,"advance"),null);
 assert.equal(transitionRuleTask(t,t.initial,"interact").environment.switchActive,true);
});
test("pressure plate opens the door only while occupied",()=>{
 const t=createRuleTask("pressure",2),occupied=transitionRuleTask(t,t.initial,"occupy-plate");
 assert.equal(occupied.environment.doorOpen,true);
 const left=transitionRuleTask(t,occupied,"leave-plate");
 assert.equal(left.environment.doorOpen,false);
 assert.equal(transitionRuleTask(t,left,"advance"),null);
});
test("movable blocker must be displaced before crossing",()=>{
 const t=createRuleTask("blocker",3);
 assert.equal(transitionRuleTask(t,t.initial,"advance"),null);
 const clear=transitionRuleTask(t,t.initial,"push-blocker");
 assert.equal(clear.environment.pathClear,true);
 assert.equal(transitionRuleTask(t,clear,"advance").environment.phase,"goal");
});
test("all generated tasks have unique complete task signatures and solve end to end",()=>{
 for(const family of Object.keys(RULE_FAMILIES)){
  const a=createRuleTask(family,10),b=createRuleTask(family,11);
  assert.notEqual(a.taskSignature,b.taskSignature);
  assert.notDeepEqual(a.layout,b.layout);
  assert.equal(solveRuleTask(a).success,true);
  assert.equal(solveRuleTask(b).success,true);
 }
});
