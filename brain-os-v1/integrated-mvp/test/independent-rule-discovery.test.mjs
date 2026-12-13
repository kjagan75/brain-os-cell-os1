import test from "node:test";
import assert from "node:assert/strict";
import {createHiddenRuleEnvironment} from "../src/independent-rule-environment.mjs";
import {IndependentRuleLearner} from "../src/independent-rule-learner.mjs";

const families=["key","switch","pressure","blocker"];
test("observations hide family labels, relations, constraints and rule identifiers",()=>{
  for(const family of families){
    const observation=createHiddenRuleEnvironment(family,3).observe();
    assert.equal("family" in observation,false);
    assert.equal("relations" in observation,false);
    assert.equal("constraints" in observation,false);
    assert.equal("ruleId" in observation,false);
    assert.equal("phase" in observation,false);
  }
});
test("learner independently discovers four causal action schemas from interventions",()=>{
  const learner=new IndependentRuleLearner();
  const discovered=[];
  for(const family of families){
    const result=learner.discover(createHiddenRuleEnvironment(family,100+discovered.length));
    assert.equal(result.discovered,true,family);
    assert.equal(result.evidence.goalVerified,true);
    discovered.push(result.schemaKey);
  }
  assert.equal(learner.schemaCount,4);
  assert.deepEqual(new Set(discovered).size,4);
  assert.deepEqual(new Set(discovered),new Set(["key|interact","switch|interact","pressure-plate|occupy","movable-blocker|push"]));
});
test("frozen learned schemas transfer to held-out layouts without writes",()=>{
  const learner=new IndependentRuleLearner();
  for(let i=0;i<families.length;i++)learner.discover(createHiddenRuleEnvironment(families[i],i));
  const frozen=learner.freeze(),before=JSON.stringify(frozen);
  for(let i=0;i<families.length;i++){
    const result=learner.solve(createHiddenRuleEnvironment(families[i],1000+i));
    assert.equal(result.success,true,families[i]);
    assert.deepEqual(result.actions.length,2);
  }
  assert.equal(JSON.stringify(learner.snapshot()),before);
});
test("snapshot restoration preserves discovered schemas and frozen state",()=>{
  const learner=new IndependentRuleLearner();
  for(let i=0;i<families.length;i++)learner.discover(createHiddenRuleEnvironment(families[i],i));
  learner.freeze();
  const restored=IndependentRuleLearner.restore(learner.snapshot());
  assert.equal(restored.schemaCount,4);
  assert.equal(restored.snapshot().frozen,true);
  assert.equal(restored.solve(createHiddenRuleEnvironment("pressure",900)).success,true);
});
test("cold-start cannot claim transfer without a discovered schema",()=>{
  const cold=new IndependentRuleLearner();
  assert.equal(cold.solve(createHiddenRuleEnvironment("blocker",999)).success,false);
});

test("learner discovers the pressure-plate release effect as well as activation",()=>{
  const learner=new IndependentRuleLearner();
  const result=learner.discover(createHiddenRuleEnvironment("pressure",77,{initialPlateOccupied:true}));
  assert.equal(result.discovered,false);
  const release=learner.snapshot().schemas.find(([schemaKey])=>schemaKey==="pressure-plate|leave");
  assert.ok(release);
  assert.equal(release[1].goalVerifiedCount,0);
  assert.ok(release[1].effects.some(effect=>effect.entityType==="door"&&effect.property==="open"&&effect.after===false));
  assert.ok(release[1].effects.some(effect=>effect.entityType==="pressure-plate"&&effect.property==="occupied"&&effect.after===false));
});
