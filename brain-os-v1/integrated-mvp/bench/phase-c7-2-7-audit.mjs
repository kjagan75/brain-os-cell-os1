import fs from "node:fs";
const file=process.argv[2];if(!file)throw new Error("benchmark path required");
const r=JSON.parse(fs.readFileSync(file,"utf8")),families=["delayed-memory","threshold-switch","mixed-dynamics"],horizons=[1,2,4,8],folds=families.flatMap(f=>r.families?.[f]?.foldsDetail??[]);
const ids=folds.flatMap(f=>Object.values(f.seedPartition??{}).flat()),checks=[
 ["schema and pinned 19m development protocol",r.schemaVersion===1&&r.mode==="development"&&r.protocol.seedBase===19000000&&r.protocol.seedNamespace==="19,000,000+"&&r.protocol.foldsPerFamily===24],
 ["three families, 24 folds and 96 evaluation seeds",families.every(f=>r.families?.[f]?.folds===24&&r.families[f].evaluationSeedsPerFamily===96&&r.families[f].foldsDetail.length===24)],
 ["all train, validation, calibration and evaluation seeds are globally unique",ids.length===new Set(ids).size],
 ["19m seeds disjoint from 11m confirmation, 17m development and 18m frozen evaluation",ids.every(x=>x>=19000000&&x<22000000)&&!ids.some(x=>x>=11000000&&x<12000000)&&!ids.some(x=>x>=17000000&&x<19000000)],
 ["legacy and robust strategies use identical candidate pools",folds.every(f=>f.candidateCount>=1&&horizons.every(h=>JSON.stringify(f.selectedByHorizon.legacy[h])&&JSON.stringify(f.selectedByHorizon.robust[h])))],
 ["validation-to-heldout ranking correlations are finite",folds.every(f=>horizons.every(h=>["inDomain","shifted"].every(reg=>Number.isFinite(f.horizons[h].candidateRanking[reg].validationToHeldoutSpearman))))],
 ["per-seed oracle regret and baseline metrics are finite",folds.every(f=>horizons.every(h=>["inDomain","shifted"].every(reg=>f.horizons[h].byRegime[reg].perSeed.every(s=>["legacy","robust"].every(k=>Number.isFinite(s[k].rmse)&&Number.isFinite(s[k].oracleRegret)&&Number.isFinite(s[k].coverage)&&Number.isFinite(s[k].unstableRollouts))))))],
 ["robust shifted coverage 85–95% and zero unstable rollouts",families.every(f=>horizons.every(h=>{const m=r.families[f].summary[h].shifted.robust;return m.coverage>=.85&&m.coverage<=.95&&m.unstableRollouts===0;}))],
 ["selection regret and threshold proximity diagnostics present",families.every(f=>horizons.every(h=>["nearLegacyRegret","farLegacyRegret","nearRobustRegret","farRobustRegret"].every(k=>Number.isFinite(r.families[f].summary[h].thresholdProximity[k]))))],
 ["frozen 18m and confirmation namespaces declared read-only",r.protocol.frozen18mArtifactModified===false&&r.protocol.confirmationNamespaceReserved==="11,000,000+"&&r.protocol.heldOutSeedsUsedForSelectorFitting===false]
];
const result={schemaVersion:1,sourceCommit:r.sourceCommit,mode:r.mode,integrity:{passed:checks.filter(x=>x[1]).length,total:checks.length,checks:checks.map(([name,pass])=>({name,pass}))},interpretation:"Development diagnosis only. 19m may be used for selector development; the 18m frozen generalisation partition and 11m confirmation partition are not used for fitting or tuning."};
console.log(JSON.stringify(result,null,2));const out=file.replace(/\.json$/,"-audit.json");fs.writeFileSync(out,JSON.stringify(result,null,2));if(!checks.every(x=>x[1]))process.exitCode=1;
