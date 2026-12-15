import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';
import {makeM13Cases} from './m13-real-environment-learning.mjs';
import {createM152ActionSelector} from './m15-2-coverage-planner.mjs';
import {compareM1532Ablation} from './m15-3-2-ablation.mjs';

const root=resolve(process.env.BRAIN_OS_M15_3_4_DIR??'.');
mkdirSync(root,{recursive:true});
const training=makeM13Cases(11501,12);
const batches=[{name:'replication-a',start:18501},{name:'replication-b',start:19501}];
const results=[];
for(const batch of batches){
  const validation=makeM13Cases(batch.start,60);
  const run=async(cost,label)=>runM15PlannerExperiment({
    controlDatabasePath:resolve(root,batch.name+'-'+label+'-control.sqlite'),
    treatmentDatabasePath:resolve(root,batch.name+'-'+label+'-treatment.sqlite'),
    trainingCases:training,validationCases:validation,
    actionSelectorFactory:()=>createM152ActionSelector({targetSwitchCost:cost}),
    milestone:'M15.3.4 '+batch.name+' persistent evidence objectives cost '+cost
  });
  const zero=await run(0,'cost-zero');
  const one=await run(1,'cost-one');
  results.push({batch:batch.name,validationSeeds:{first:batch.start,last:batch.start+59,count:60},
    zeroCost:zero,oneCost:one,paired:compareM1532Ablation(zero,one)});
}
const allPaired=results.flatMap(x=>x.paired.paired);
const sumDiagnostics=(arm,key)=>results.reduce((sum,batch)=>
  sum+(batch[arm].policyDiagnostics?.[key]??0),0);
const aggregate={
  pairedSeeds:allPaired.length,
  costOneWins:allPaired.filter(x=>x.actionsSaved>0).length,
  ties:allPaired.filter(x=>x.actionsSaved===0).length,
  costZeroWins:allPaired.filter(x=>x.actionsSaved<0).length,
  meanActionsSavedByCostOne:allPaired.reduce((s,x)=>s+x.actionsSaved,0)/allPaired.length,
  safetyFailures:results.reduce((s,x)=>s+x.paired.oneCost.safetyFailures,0),
  outcomeRegressions:results.reduce((s,x)=>s+x.paired.outcomeRegressions,0),
  predictionMismatches:results.map(x=>({batch:x.batch,
    zeroCost:x.paired.zeroCost.predictionMismatches,oneCost:x.paired.oneCost.predictionMismatches})),
  evidenceObjectives:{
    costZero:{created:sumDiagnostics('zeroCost','evidenceObjectivesCreated'),
      completed:sumDiagnostics('zeroCost','evidenceObjectivesCompleted'),
      dormant:sumDiagnostics('zeroCost','evidenceObjectivesDormant'),
      resumed:sumDiagnostics('zeroCost','evidenceObjectivesResumed')},
    costOne:{created:sumDiagnostics('oneCost','evidenceObjectivesCreated'),
      completed:sumDiagnostics('oneCost','evidenceObjectivesCompleted'),
      dormant:sumDiagnostics('oneCost','evidenceObjectivesDormant'),
      resumed:sumDiagnostics('oneCost','evidenceObjectivesResumed')}
  },
  targetSelection:{
    costZeroRankingChanges:sumDiagnostics('zeroCost','decisionsWherePenaltyChangedWinner'),
    costOneRankingChanges:sumDiagnostics('oneCost','decisionsWherePenaltyChangedWinner'),
    costOnePenaltyEligibleCandidates:sumDiagnostics('oneCost','penaltyEligibleCandidateCount'),
    costOneDecisionsWithPreviousTarget:sumDiagnostics('oneCost','decisionsWithPreviousTarget'),
    costOnePreviousTargetCandidatePresent:sumDiagnostics('oneCost','decisionsWithPreviousTargetCandidate')
  }
};
aggregate.decision='diagnostic and paired benchmark only; no automatic promotion. Require independent replication, no safety/prediction regression, and measurable paired benefit before considering promotion.';
console.log(JSON.stringify({
  milestone:'M15.3.4 — persistent evidence objectives',
  design:{trainingSeeds:'11501–11512',replicationA:'18501–18560',replicationB:'19501–19560',
    pairedWithinEachBatch:true,separatePersistentDatabases:true,validationModelFrozen:true,
    variants:[{name:'stable objectives, no switch penalty',targetSwitchCost:0},
      {name:'stable objectives, experimental switch penalty',targetSwitchCost:1}],
    baseline:'conventional partial-map BFS',safetyThresholdsChanged:false,
    objectiveIdentity:'map-frontier cell coordinate; transition tile + key-state + action',
    objectiveLifecycle:['active','dormant','completed'],
    persistenceScope:'episode-local working memory; learned maps and transition evidence remain in SQLite'},
  results,aggregate,
  promotionDecision:'No automatic promotion. Review paired action outcomes, objective lifecycle and selection telemetry before changing defaults.'
},null,2));
