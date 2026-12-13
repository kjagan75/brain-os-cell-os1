import test from "node:test";
import assert from "node:assert/strict";
import {TRAIN_SEEDS,HELD_OUT_SEEDS,assertDisjointSeeds,auditLearnerInputs,wilsonInterval,expectedCalibrationError,coverageReport,runHeldOutEvaluation} from "../src/validation.mjs";

test("training and held-out seed sets are deterministic and disjoint",()=>{
  assert.equal(assertDisjointSeeds(),true);
  assert.equal(TRAIN_SEEDS.length,20);
  assert.equal(HELD_OUT_SEEDS.length,20);
  assert.equal(new Set([...TRAIN_SEEDS,...HELD_OUT_SEEDS]).size,40);
});
test("learner input leakage audit rejects hidden labels and latent variables",()=>{
  assert.equal(auditLearnerInputs([{x:1,y:2,requestedX:-1}]).passed,true);
  assert.equal(auditLearnerInputs([{x:1,y:2,world:"DIRECT"}]).passed,false);
  assert.equal(auditLearnerInputs([{x:1,y:2,u:0.4}]).passed,false);
  assert.equal(auditLearnerInputs([{x:1,y:2,oracle:true}]).passed,false);
});
test("Wilson interval is bounded and contains the observed proportion",()=>{
  const ci=wilsonInterval(90,100);
  assert.ok(ci.lower<0.9&&ci.upper>0.9);
  assert.deepEqual(wilsonInterval(0,0),{lower:null,upper:null});
});
test("ECE is zero for perfectly calibrated confidence bins",()=>{
  const result=expectedCalibrationError([{confidence:1,correct:true},{confidence:0,correct:false}]);
  assert.equal(result.ece,0);
});
test("coverage and selective accuracy treat abstention separately",()=>{
  const result=coverageReport([{status:"supported",correct:true},{status:"undetermined",correct:false},{status:"none",correct:false}]);
  assert.equal(result.coverage,2/3);
  assert.equal(result.selectiveAccuracy,0.5);
  assert.equal(result.abstained,1);
});
test("equal-budget comparator evaluates random and adaptive sample-balance policies",()=>{
  const result=runHeldOutEvaluation().comparator;
  assert.equal(result.equalBudget,true);
  assert.equal(result.random.totalCases,120);
  assert.equal(result.adaptiveBalance.totalCases,120);
  assert.equal(result.random.perCaseBudget,600);
  assert.equal(result.adaptiveBalance.perCaseBudget,600);
  assert.equal(result.random.totalInterventionBudget,result.adaptiveBalance.totalInterventionBudget);
  assert.equal(result.cases.length,240);
  assert.ok(Number.isFinite(result.adaptiveBalance.meanAbsoluteEffectError));
  assert.equal(result.pairedSeedClusterCount,20);
  assert.equal(result.pairedSeedClusterMeanErrorDifference95T.clusterCount,20);
  assert.equal(result.pairedSeedClusterMeanErrorDifference95T.strataPerCluster,6);
  assert.ok(result.pairedSeedClusterMeanErrorDifference95T.confidenceInterval95.lower<0);
  assert.ok(result.pairedSeedClusterMeanErrorDifference95T.confidenceInterval95.upper<0);
});
test("held-out evaluation reports all worlds and missingness conditions",()=>{
  const result=runHeldOutEvaluation();
  assert.equal(result.heldOutCases,120);
  assert.equal(result.learnerInputAudit,"passed");
  assert.equal(result.comparator.equalBudget,true);
  assert.equal(Object.keys(result.byWorldCondition).length,6);
});
