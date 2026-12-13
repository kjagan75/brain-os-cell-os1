import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const reportPath=process.argv[2];
if(!reportPath) throw new Error('Usage: node phase-c4-audit.mjs <benchmark-report.json>');
const report=JSON.parse(readFileSync(reportPath,'utf8'));
assert.equal(report.experiment,'BRAIN-OS Sprint 1.1.7 C.4.5 compositional causal generalisation');
assert.equal(report.heldOut.programHashDisclosureToLearner,false);
assert.equal(report.heldOut.count,report.heldOut.seeds.length);
assert.equal(new Set(report.heldOut.seeds).size,report.heldOut.seeds.length);
assert.ok(report.heldOut.seeds.every(seed=>seed!==report.training.seed),'train/test seed overlap');
assert.equal(report.budget.maxActionsPerPolicy,report.budget.candidateActionsPerTask);
assert.equal(report.budget.allPoliciesSameMaximum,true);
assert.ok(report.audit.allBudgetsRespected);
assert.ok(report.audit.pairedSameSeeds);
assert.ok(report.audit.noModelWritesDuringEvaluation);
assert.ok(report.persistence.separateProcessRestore);
assert.ok(report.persistence.identical);
assert.equal(report.persistence.modelHashBefore,report.persistence.modelHashAfterRestart);
assert.equal(report.persistence.modelHashBefore,report.persistence.modelHashAfterEvaluation);
for(const policy of ['planner','random','shortestPathOrdered']) {
  assert.ok(report.metrics[policy].successRate>=0 && report.metrics[policy].successRate<=1);
  assert.ok(report.metrics[policy].meanActions<=report.budget.maxActionsPerPolicy);
}
assert.ok(report.paired.plannerVsRandomSuccess.ci95[0] <= report.paired.plannerVsRandomSuccess.ci95[1]);
assert.ok(report.paired.plannerVsShortestPathSuccess.ci95[0] <= report.paired.plannerVsShortestPathSuccess.ci95[1]);
const audit={
  status:'passed',
  checks:[
    'train/test seed disjointness',
    'learner receives no hidden program hash',
    'paired same-seed policy evaluation',
    'common maximum action budget',
    'per-policy budget compliance',
    'frozen model unchanged during held-out evaluation',
    'separate-process persistence hash equality',
    'paired bootstrap interval integrity'
  ],
  benchmarkReport:reportPath,
  modelHash:report.persistence.modelHashBefore
};
writeFileSync(reportPath.replace(/\.json$/,'-audit.json'),JSON.stringify(audit,null,2)+'\n');
process.stdout.write(JSON.stringify(audit,null,2)+'\n');
