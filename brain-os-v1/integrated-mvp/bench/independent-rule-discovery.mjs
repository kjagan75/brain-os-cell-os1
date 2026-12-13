import {createHiddenRuleEnvironment,candidateInterventions} from "../src/independent-rule-environment.mjs";
import {IndependentRuleLearner} from "../src/independent-rule-learner.mjs";
import {createHash} from "node:crypto";
const families=["key","switch","pressure","blocker"];
const learner=new IndependentRuleLearner();
const training=[];
for(let f=0;f<families.length;f++){
  const result=learner.discover(createHiddenRuleEnvironment(families[f],f));
  training.push({taskFamily:families[f],discovered:result.discovered,schemaKey:result.schemaKey??null,
    interventions:result.interventions??0,evidence:result.evidence??null});
}
const pressureRelease=learner.discover(createHiddenRuleEnvironment("pressure",4,{initialPlateOccupied:true}));
const pressureReleaseEvidence={observed:learner.snapshot().schemas.find(([k])=>k==="pressure-plate|leave")?.[1]??null,
  goalVerified:pressureRelease.evidence?.goalVerified??false};
const frozen=learner.freeze(),frozenSnapshot=JSON.stringify(frozen),test=[],cold=[];
for(let f=0;f<families.length;f++){
  let successes=0,totalActions=0,coldSuccesses=0,coldActions=0;
  for(let layout=100;layout<120;layout++){
    const result=learner.solve(createHiddenRuleEnvironment(families[f],layout));
    if(result.success)successes++;
    totalActions+=result.actions.length;
    test.push({family:families[f],layout,success:result.success,actions:result.actions});
    const env=createHiddenRuleEnvironment(families[f],layout),initial=env.observe(),candidates=candidateInterventions(initial);
    const chosen=(layout*7+f*3)%candidates.length;
    env.step(candidates[chosen]);
    const goal=env.step("move-to-goal");
    const coldSuccess=goal.done;
    if(coldSuccess)coldSuccesses++;
    coldActions+=2;
    cold.push({family:families[f],layout,success:coldSuccess,actions:[candidates[chosen], "move-to-goal"]});
  }
  training[f].heldOut={tasks:20,successes,successRate:successes/20,meanActions:totalActions/20};
  training[f].coldStart={tasks:20,successes:coldSuccesses,successRate:coldSuccesses/20,meanActions:coldActions/20};
}
const report={schemaVersion:1,experiment:"sprint-1.1.7-phase-c2-independent-rule-discovery-transfer",
  protocol:{trainingLayouts:"0-3 (one discovery episode per family)",heldOutLayouts:"100-119 per family",
    testLabelsHiddenFromLearner:true,observationOmitsRelationsConstraintsAndRuleIds:true,
    frozenBeforeHeldOut:true,heldOutWrites:0,actionsPerTask:2,
    coldStart:"No learned schemas; one generic intervention selected by a fixed deterministic schedule, then move-to-goal."},
  discoveredSchemas:frozen.schemas,pressureReleaseEvidence,training,test,coldStart: cold,
  heldOutSummary:{tasks:test.length,successes:test.filter(x=>x.success).length,
    successRate:test.filter(x=>x.success).length/test.length,
    meanActions:test.reduce((n,x)=>n+x.actions.length,0)/test.length,
    coldStartSuccesses:cold.filter(x=>x.success).length,coldStartSuccessRate:cold.filter(x=>x.success).length/cold.length,
    coldStartMeanActions:cold.reduce((n,x)=>n+x.actions.length,0)/cold.length,
    frozenModelUnchanged:JSON.stringify(learner.snapshot())===frozenSnapshot,
    frozenModelSha256:createHash("sha256").update(frozenSnapshot).digest("hex")},
  limitations:["Layouts vary by offset but retain the same small environment topology and object vocabulary.",
    "This establishes intervention-based rule discovery and within-family layout transfer, not transfer to unseen rule families.",
    "The cold-start reference has the same two-action budget but uses a fixed generic intervention schedule; it is not an adaptive exploration policy or a full paired statistical comparison."]};
console.log(JSON.stringify(report,null,2));
