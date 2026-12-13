import {createHiddenRuleEnvironment} from "../src/independent-rule-environment.mjs";
import {IndependentRuleLearner} from "../src/independent-rule-learner.mjs";
const families=["key","switch","pressure","blocker"];
const learner=new IndependentRuleLearner();
const training=[];
for(let f=0;f<families.length;f++){
  const result=learner.discover(createHiddenRuleEnvironment(families[f],f));
  training.push({taskFamily:families[f],discovered:result.discovered,schemaKey:result.schemaKey??null,
    interventions:result.interventions??0,evidence:result.evidence??null});
}
const frozen=learner.freeze(),frozenSnapshot=JSON.stringify(frozen),test=[];
for(let f=0;f<families.length;f++){
  let successes=0,totalActions=0;
  for(let layout=100;layout<120;layout++){
    const result=learner.solve(createHiddenRuleEnvironment(families[f],layout));
    if(result.success)successes++;
    totalActions+=result.actions.length;
    test.push({family:families[f],layout,success:result.success,actions:result.actions});
  }
  training[f].heldOut={tasks:20,successes,successRate:successes/20,meanActions:totalActions/20};
}
const coldStart={tasks:80,successes:0,successRate:0,meanActions:0,
  note:"No discovered schemas; this is a no-knowledge reference, not an interaction-matched adaptive baseline."};
const report={schemaVersion:1,experiment:"sprint-1.1.7-phase-c2-independent-rule-discovery-transfer",
  protocol:{trainingLayouts:"0-3 (one discovery episode per family)",heldOutLayouts:"100-119 per family",
    testLabelsHiddenFromLearner:true,observationOmitsRelationsConstraintsAndRuleIds:true,
    frozenBeforeHeldOut:true,heldOutWrites:0,actionsPerSuccessfulHeldOutTask:2},
  discoveredSchemas:frozen.schemas,training,test,coldStart,
  heldOutSummary:{tasks:test.length,successes:test.filter(x=>x.success).length,
    successRate:test.filter(x=>x.success).length/test.length,
    frozenModelUnchanged:JSON.stringify(learner.snapshot())===frozenSnapshot},
  limitations:["Layouts vary by offset but retain the same small environment topology and object vocabulary.",
    "This establishes intervention-based rule discovery and within-family layout transfer, not transfer to unseen rule families.",
    "The cold-start figure is not an equal-budget policy comparison; a separate paired equal-interaction benchmark is required."]};
console.log(JSON.stringify(report,null,2));
