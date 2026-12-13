import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence, observeWorld } from "../src/world.mjs";
import { runGoalRelativeValidation } from "../src/goal-relative-validation.mjs";

test("goal-relative candidate is frozen and evaluated with paired per-seed intervals",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-goal-relative-"));
  const agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
    const result=runGoalRelativeValidation(agent,{trainingSeeds:[18000,18001,18002,18003],
      sameDynamicsSeeds:[18100,18101,18102,18103],changedDynamicsSeeds:[18200,18201,18202,18203],
      alternateObservationSeeds:[18300,18301,18302,18303],steps:24,horizon:6,goalState:[0.2,-0.1],bootstrapSamples:500});
    assert.equal(result.protocol.seedSplitsDisjoint,true);
    assert.equal(result.protocol.frozenBeforeEvaluation,true);
    assert.equal(result.protocol.estimatorChanged,false);
    assert.equal(result.protocol.plannerChanged,false);
    assert.equal(result.protocol.productionPromotion,false);
    assert.equal(result.protocol.candidateFeatures.length,10);
    for(const key of ["sameDynamics","changedDynamics","alternateObservations"]){
      const condition=result[key];
      assert.equal(condition.paired.mae.nSeeds,4);
      assert.equal(condition.protocol.goalReference.sensorVariant,key==="alternateObservations"?"alternate":(key==="changedDynamics"?"base":"base"));
      assert.equal(condition.paired.rmse.nSeeds,4);
      assert.equal(condition.paired.mae.paired.length,4);
      assert.ok(condition.paired.mae.bootstrap95[0]<=condition.paired.mae.bootstrap95[1]);
      assert.ok(condition.paired.rmse.bootstrap95[0]<=condition.paired.rmse.bootstrap95[1]);
    }
    assert.deepEqual(result.alternateObservations.protocol.goalReference.encodedGoal,agent.encode(observeWorld([0.2,-0.1],"alternate")));
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});

test("goal-relative validation rejects reused seeds across partitions",()=>{
  const dir=mkdtempSync(join(tmpdir(),"brain-os-goal-relative-overlap-"));
  const agent=new Sprint1Agent(join(dir,"brain.sqlite"));
  try{
    agent.bootstrap(createBootstrapSequence({seed:41,steps:260}));
    assert.throws(()=>runGoalRelativeValidation(agent,{trainingSeeds:[1,2],sameDynamicsSeeds:[2,3],
      changedDynamicsSeeds:[4],alternateObservationSeeds:[5]}),/seed partitions overlap/);
  }finally{agent.close();rmSync(dir,{recursive:true,force:true});}
});
