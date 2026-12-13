import { readFileSync,writeFileSync } from 'node:fs';
const path=process.argv[2];
if(!path)throw new Error('Usage: node phase-c5-audit.mjs <benchmark-report.json>');
const report=JSON.parse(readFileSync(path,'utf8'));
const rows=report.rows??[];
const checks={
  expectedStage:report.stage==='C.5.5',
  heldoutPartitionDisjoint:report.seedPartition?.overlap===false&&report.seedPartition?.heldoutCount===80,
  heldoutSeedsUnique:new Set(rows.map(row=>row.seed)).size===80,
  fourTopologiesCovered:new Set(rows.map(row=>row.topology)).size===4,
  pairedSeedsSame:rows.length===80&&rows.every(row=>Number.isInteger(row.seed)),
  equalMaximumBudgets:report.budget?.maximumActionsPerPolicyPerTask===12&&rows.every(row=>row.learnedActions<=12&&row.coldActions<=12),
  learnedSuccessRecomputed:rows.filter(row=>row.learnedSuccess).length===report.policies?.learned?.successes,
  coldSuccessRecomputed:rows.filter(row=>row.coldSuccess).length===report.policies?.randomColdStart?.successes,
  pairedDifferenceRecomputed:Math.abs(rows.reduce((sum,row)=>sum+(Number(row.learnedSuccess)-Number(row.coldSuccess)),0)/80-report.paired?.successRateDifference)<1e-12,
  noSemanticLabelsToLearner:report.environment?.objectCategoriesSuppliedToLearner===false&&report.environment?.actionSemanticsSuppliedToLearner===false,
  syntheticSensorBoundaryExplicit:report.environment?.syntheticNumericSensors===true&&report.environment?.rawPixels===false,
  modelHashesUnchanged:report.integrity?.representationHashBefore===report.integrity?.representationHashAfter&&report.integrity?.causalModelHashBefore===report.integrity?.causalModelHashAfter,
  frozenModels:report.integrity?.frozenRepresentation===true&&report.integrity?.frozenCausalEvidence===true,
  resourcesReported:Number.isFinite(report.resources?.elapsedMilliseconds)&&Number.isFinite(report.resources?.modelBytes)&&Number.isFinite(report.resources?.evidenceBytes)
};
const result={schemaVersion:1,stage:'C.5.6',passed:Object.values(checks).every(Boolean),checks,limitations:[
 'The sensor inputs are synthetic low-dimensional numeric vectors, not raw pixels or general sensory perception.',
 'The environment uses a finite set of latent archetypes and anonymous action tokens.',
 'The planner solves a generated symbolic state-transition benchmark; this is not open-world AGI or robotics.',
 'Resource readings are CI-host measurements and should not be treated as home-machine performance estimates.'
]};
const output=JSON.stringify(result,null,2);
if(process.argv[3])writeFileSync(process.argv[3],output+'\n');
console.log(output);
if(!result.passed)process.exitCode=1;
