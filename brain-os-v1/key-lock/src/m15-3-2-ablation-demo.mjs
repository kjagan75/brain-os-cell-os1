import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';
import {makeM13Cases} from './m13-real-environment-learning.mjs';
import {createM152ActionSelector} from './m15-2-coverage-planner.mjs';
import {compareM1532Ablation} from './m15-3-2-ablation.mjs';

const root=resolve(process.env.BRAIN_OS_M15_3_2_DIR??'.');
mkdirSync(root,{recursive:true});
const training=makeM13Cases(10501,12);
const batches=[{name:'replication-a',start:16501},{name:'replication-b',start:17501}];
const results=[];
for(const batch of batches){
  const validation=makeM13Cases(batch.start,60);
  const run=async(cost,label)=>runM15PlannerExperiment({
    controlDatabasePath:resolve(root,batch.name+'-'+label+'-control.sqlite'),
    treatmentDatabasePath:resolve(root,batch.name+'-'+label+'-treatment.sqlite'),
    trainingCases:training,validationCases:validation,
    actionSelectorFactory:()=>createM152ActionSelector({targetSwitchCost:cost}),
    milestone:'M15.3.2 '+batch.name+' target-switch-cost '+cost
  });
  const zero=await run(0,'cost-zero');
  const one=await run(1,'cost-one');
  results.push({batch:batch.name,validationSeeds:{first:batch.start,last:batch.start+59,count:60},
    zeroCost:zero,oneCost:one,ablation:compareM1532Ablation(zero,one)});
}
const allPaired=results.flatMap(x=>x.ablation.paired);
const aggregate={
  pairedSeeds:allPaired.length,
  costOneWins:allPaired.filter(x=>x.actionsSaved>0).length,
  ties:allPaired.filter(x=>x.actionsSaved===0).length,
  costZeroWins:allPaired.filter(x=>x.actionsSaved<0).length,
  meanActionsSavedByCostOne:allPaired.reduce((s,x)=>s+x.actionsSaved,0)/allPaired.length,
  safetyFailures:results.reduce((s,x)=>s+x.ablation.oneCost.safetyFailures,0),
  outcomeRegressions:results.reduce((s,x)=>s+x.ablation.outcomeRegressions,0),
  predictionMismatches:results.map(x=>({batch:x.batch,zeroCost:x.ablation.zeroCost.predictionMismatches,
    oneCost:x.ablation.oneCost.predictionMismatches})),
  targetSwitchesZero:results.reduce((s,x)=>s+x.ablation.zeroCost.targetSwitches,0),
  targetSwitchesOne:results.reduce((s,x)=>s+x.ablation.oneCost.targetSwitches,0),
  meanActionsZero:results.reduce((s,x)=>s+x.ablation.zeroCost.meanActions,0)/results.length,
  meanActionsOne:results.reduce((s,x)=>s+x.ablation.oneCost.meanActions,0)/results.length,
  meanBfsActions:results.reduce((s,x)=>s+x.ablation.bfsMeanActions,0)/results.length
};
const bothBatchesPass=results.every(x=>x.ablation.decision.startsWith('candidate benefit observed'));
aggregate.decision=bothBatchesPass&&aggregate.meanActionsSavedByCostOne>0&&
  aggregate.safetyFailures===0&&aggregate.outcomeRegressions===0&&
  aggregate.targetSwitchesOne<aggregate.targetSwitchesZero&&
  aggregate.predictionMismatches.every(x=>x.oneCost<=x.zeroCost)
  ? 'replicated target-continuity benefit; eligible for review, not automatic promotion'
  : 'benefit not replicated or a guardrail failed; retain cost-zero default';
console.log(JSON.stringify({milestone:'M15.3.2 — target-continuity ablation',
 design:{trainingSeeds:'10501–10512',replicationA:'16501–16560',replicationB:'17501–17560',
   pairedWithinEachBatch:true,separatePersistentDatabases:true,validationModelFrozen:true,
   variants:[{name:'M15.2.1 control',targetSwitchCost:0},{name:'M15.3.1 treatment',targetSwitchCost:1}],
   baseline:'conventional partial-map BFS',safetyThresholdsChanged:false},results,aggregate,
 promotionDecision:'No automatic promotion. Both independent paired batches must demonstrate benefit with no success, safety, or prediction regression.'},null,2));
