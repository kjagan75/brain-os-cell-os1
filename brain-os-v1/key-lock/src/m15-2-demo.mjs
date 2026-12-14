import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';
import {makeM13Cases} from './m13-real-environment-learning.mjs';
import {createM152ActionSelector} from './m15-2-coverage-planner.mjs';

const root=resolve(process.env.BRAIN_OS_M15_2_DIR??'.');
mkdirSync(root,{recursive:true});
const report=runM15PlannerExperiment({
  controlDatabasePath:resolve(root,'brain-os-m15-2-control.sqlite'),
  treatmentDatabasePath:resolve(root,'brain-os-m15-2-treatment.sqlite'),
  trainingCases:makeM13Cases(10501,12),
  validationCases:makeM13Cases(13501,60),
  actionSelectorFactory:()=>createM152ActionSelector(),
  milestone:'M15.2.1 — goal-directed coverage efficiency'
});
report.diagnosticObjective='Reduce exploration detours by ranking reachable evidence gaps using information gain divided by estimated total route cost to the goal.';
report.efficiencyObjective='Prefer goal-aligned evidence frontiers over nearer but goal-irrelevant frontiers; retain supported-transition-only reachability and one-step guarded execution.';
report.validationSeedPolicy='Independent replication on fresh paired validation seeds 13501–13560; disjoint from the initial M15.2 validation batch and all earlier M15/M15.1 validation ranges. The M13 control and M15.2 treatment use identical validation seeds and separate SQLite databases.';
report.coverageDiagnostics=report.policyDiagnostics;
report.promotionDecision='pending independent held-out evidence; no automatic promotion';
console.log(JSON.stringify(report,null,2));
