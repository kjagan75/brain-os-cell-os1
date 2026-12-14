import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runM15PlannerExperiment} from './m15-planner-experiment.mjs';

const root=resolve(process.env.BRAIN_OS_M15_1_DIR??'.');
mkdirSync(root,{recursive:true});
const report=runM15PlannerExperiment({
  controlDatabasePath:resolve(root,'brain-os-m15-1-control.sqlite'),
  treatmentDatabasePath:resolve(root,'brain-os-m15-1-treatment.sqlite')
});
report.milestone='M15.1 — planner coverage and fallback diagnosis';
report.diagnosticObjective='Explain when the M15 planner can produce a complete supported route and why it falls back; no planner policy or threshold changes.';
report.promotionDecision='diagnostic-only; no performance improvement claimed';
report.diagnosticSummary={
  totalPlannerCalls:report.policyDiagnostics.plans,
  completeSupportedPlans:report.policyDiagnostics.successfulPlans,
  completePlanRate:report.policyDiagnostics.plans?report.policyDiagnostics.successfulPlans/report.policyDiagnostics.plans:0,
  fallbackCalls:report.policyDiagnostics.fallbackActions,
  fallbackRate:report.policyDiagnostics.plans?report.policyDiagnostics.fallbackActions/report.policyDiagnostics.plans:0,
  fallbackModes:report.policyDiagnostics.fallbackReasons,
  preKey:report.policyDiagnostics.phases['pre-key'],
  postKey:report.policyDiagnostics.phases['post-key'],
  searchRejections:report.policyDiagnostics.search,
  episodes:report.policyDiagnostics.episodes
};
console.log(JSON.stringify(report,null,2));
