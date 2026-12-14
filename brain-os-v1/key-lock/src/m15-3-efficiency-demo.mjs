import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';
import {makeM13Cases} from './m13-real-environment-learning.mjs';
import {createM152ActionSelector} from './m15-2-coverage-planner.mjs';

const root=resolve(process.env.BRAIN_OS_M15_3_DIR??'.');
mkdirSync(root,{recursive:true});
const report=runM15PlannerExperiment({
  controlDatabasePath:resolve(root,'brain-os-m15-3-control.sqlite'),
  treatmentDatabasePath:resolve(root,'brain-os-m15-3-treatment.sqlite'),
  trainingCases:makeM13Cases(10501,12),
  validationCases:makeM13Cases(14501,60),
  actionSelectorFactory:()=>createM152ActionSelector(),
  milestone:'M15.3 — action-level planning-efficiency diagnosis'
});
const totals={actions:0,uniqueObservedTiles:0,goalDistanceDecreases:0,goalDistanceIncreases:0,
  goalDistanceUnchanged:0,revisitedPositions:0,uniqueVisitedPositions:0,actionSources:{}};
for(const episode of report.perEpisodeDiagnostics){
  const d=episode.planning;
  if(!d) continue;
  for(const key of ['actions','uniqueObservedTiles','goalDistanceDecreases','goalDistanceIncreases',
    'goalDistanceUnchanged','revisitedPositions','uniqueVisitedPositions']) totals[key]+=d[key]??0;
  for(const [source,count] of Object.entries(d.actionSources??{}))
    totals.actionSources[source]=(totals.actionSources[source]??0)+count;
}
report.diagnosticObjective='Attribute the learned planner’s action cost to predictive execution, evidence acquisition, travel to evidence, and avoidable-looking detours without changing policy behaviour.';
report.validationSeedPolicy='Fresh paired validation seeds 14501–14560; training seeds 10501–10512 are held fixed for comparability; model frozen during validation.';
report.actionLevelDiagnostics={episodes:report.perEpisodeDiagnostics.length,totals,
  meanActions:report.validation.m15Treatment.meanActions,
  bfsMeanActions:report.validation.conventionalBaseline.meanActions,
  actionCostGap:report.validation.m15Treatment.meanActions-report.validation.conventionalBaseline.meanActions};
report.promotionDecision='diagnostic-only; no planner promotion or behaviour change';
console.log(JSON.stringify(report,null,2));
