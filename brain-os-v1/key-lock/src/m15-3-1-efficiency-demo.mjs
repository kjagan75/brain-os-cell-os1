import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';
import {makeM13Cases} from './m13-real-environment-learning.mjs';
import {createM152ActionSelector} from './m15-2-coverage-planner.mjs';

const root=resolve(process.env.BRAIN_OS_M15_3_1_DIR??'.');
mkdirSync(root,{recursive:true});
const report=runM15PlannerExperiment({
  controlDatabasePath:resolve(root,'brain-os-m15-3-1-control.sqlite'),
  treatmentDatabasePath:resolve(root,'brain-os-m15-3-1-treatment.sqlite'),
  trainingCases:makeM13Cases(10501,12),
  validationCases:makeM13Cases(15501,60),
  actionSelectorFactory:()=>createM152ActionSelector({targetSwitchCost:1}),
  milestone:'M15.3.1 — coverage-efficient routing'
});
const totals={targetDistanceMeasured:0,targetDistanceDecreases:0,targetDistanceIncreases:0,
  targetDistanceUnchanged:0,goalDistanceDecreases:0,goalDistanceIncreases:0,
  revisitedPositions:0,actions:0,actionSources:{}};
for(const episode of report.perEpisodeDiagnostics){
  const d=episode.planning;
  if(!d) continue;
  for(const key of Object.keys(totals)) if(typeof totals[key]==='number') totals[key]+=d[key]??0;
  for(const [source,count] of Object.entries(d.actionSources??{})) totals.actionSources[source]=(totals.actionSources[source]??0)+count;
}
report.actionLevelDiagnostics={episodes:report.perEpisodeDiagnostics.length,totals,
  meanActions:report.validation.m15Treatment.meanActions,
  bfsMeanActions:report.validation.conventionalBaseline.meanActions,
  actionCostGap:report.validation.m15Treatment.meanActions-report.validation.conventionalBaseline.meanActions};
report.targetContinuityCost=1;
report.promotionDecision='held-out evidence required; no automatic promotion';
console.log(JSON.stringify(report,null,2));
