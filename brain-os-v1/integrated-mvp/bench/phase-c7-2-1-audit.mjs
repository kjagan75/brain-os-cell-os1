import fs from "node:fs";
import {FAMILIES,FOLD_COUNT,partitionIsDisjoint} from "./phase-c7-2-1-seed-protocol.mjs";
const path=process.argv[2];
if(!path) throw new Error("benchmark path required");
const report=JSON.parse(fs.readFileSync(path,"utf8"));
const familyNames=Object.keys(report.families??{});
const folds=familyNames.flatMap(name=>report.families[name].foldsDetail??[]);
const allSeedIds=folds.flatMap(f=>Object.values(f.seedPartition??{}).flat());
const checks=[
  ["schema version 2",report.schemaVersion===2],
  ["source commit recorded",typeof report.sourceCommit==="string"&&/^[0-9a-f]{40}$/i.test(report.sourceCommit)],
  ["three expected mechanism families",FAMILIES.every(x=>familyNames.includes(x))&&familyNames.length===FAMILIES.length],
  ["24 folds per family",FAMILIES.every(x=>report.families[x].folds===FOLD_COUNT&&report.families[x].foldsDetail.length===FOLD_COUNT)],
  ["four train, two validation, two calibration and four test seeds per fold",folds.every(f=>f.seedPartition.train.length===4&&f.seedPartition.validation.length===2&&f.seedPartition.calibration.length===2&&f.seedPartition.test.length===4)],
  ["seed partitions disjoint within each fold",folds.every(f=>partitionIsDisjoint(f.seedPartition))],
  ["seed partitions disjoint across all folds and families",allSeedIds.length===new Set(allSeedIds).size],
  ["test seeds paired across in-domain and shifted regimes",folds.every(f=>JSON.stringify(f.regimes.inDomain.testSeeds)===JSON.stringify(f.regimes.shifted.testSeeds))],
  ["96 untouched test seeds per family",FAMILIES.every(x=>report.families[x].untouchedTestSeeds===96)],
  ["ensemble, current and temporal metrics at every horizon",FAMILIES.every(x=>[1,2,4,8].every(h=>["ensemble","current","temporal"].every(m=>Number.isFinite(report.families[x].summary.shifted.horizonRmse[h][m])&&Number.isFinite(report.families[x].summary.inDomain.horizonRmse[h][m]))))],
  ["horizon-specific uncertainty coverage",FAMILIES.every(x=>[1,2,4,8].every(h=>[report.families[x].summary.shifted.intervalCoverage[h],report.families[x].summary.inDomain.intervalCoverage[h]].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))],
  ["representation detector fold-level confusion matrix",report.representationDetection?.observations===FAMILIES.length*FOLD_COUNT&&Number.isFinite(report.representationDetection.recall)&&Number.isFinite(report.representationDetection.specificity)&&report.representationDetection.truePositive+report.representationDetection.falseNegative+report.representationDetection.trueNegative+report.representationDetection.falsePositive===FAMILIES.length*FOLD_COUNT],
  ["limitations disclosed",Array.isArray(report.limitations)&&report.limitations.length>=6]
];
const result={schemaVersion:1,sourceCommit:report.sourceCommit,passed:checks.filter(x=>x[1]).length,total:checks.length,checks:checks.map(([name,pass])=>({name,pass})),interpretation:"Integrity only: does not imply a performance win, correct representation detection or well-calibrated uncertainty."};
fs.writeFileSync(path.replace(/\.json$/,"-audit.json"),JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
if(result.passed!==result.total) process.exitCode=1;
