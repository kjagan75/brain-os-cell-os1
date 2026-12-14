import fs from "node:fs";
const file=process.argv[2];if(!file)throw new Error("benchmark path required");
const r=JSON.parse(fs.readFileSync(file,"utf8")),families=["delayed-memory","threshold-switch","mixed-dynamics"],horizons=[1,2,4,8],strategies=["adaptive","residual","conservative"];
const folds=families.flatMap(name=>r.families?.[name]?.foldsDetail??[]),seedSets=folds.flatMap(f=>Object.values(f.seedPartition??{}).flat());
const checks=[
 ["schema and source commit",r.schemaVersion===1&&/^[0-9a-f]{40}$/i.test(r.sourceCommit??"")],
 ["three expected mechanism families",families.every(x=>r.families?.[x])&&Object.keys(r.families).length===3],
 ["24 folds and 96 final seeds per family",families.every(x=>r.families[x].folds===24&&r.families[x].untouchedFinalTestSeeds===96&&r.families[x].foldsDetail.length===24)],
 ["4/2/2/4 disjoint train, validation, calibration and final test partitions",folds.every(f=>f.seedPartition.train.length===4&&f.seedPartition.validation.length===2&&f.seedPartition.calibration.length===2&&f.seedPartition.test.length===4&&new Set(Object.values(f.seedPartition).flat()).size===12)],
 ["all seed IDs globally disjoint",seedSets.length===new Set(seedSets).size],
 ["final test seeds paired in-domain and shifted",folds.every(f=>JSON.stringify(f.seedPartition.test)===JSON.stringify(f.regimes.inDomain.testSeeds)&&JSON.stringify(f.seedPartition.test)===JSON.stringify(f.regimes.shifted.testSeeds))],
 ["final test seeds excluded from calibration",folds.every(f=>f.seedPartition.test.every(s=>!f.seedPartition.calibration.includes(s)))],
 ["all three uncertainty policies report every horizon",families.every(x=>["inDomain","shifted"].every(reg=>strategies.every(s=>horizons.every(h=>["coverage","meanIntervalWidth","rmse"].every(k=>Number.isFinite(r.families[x].summary[reg].uncertainty[s][h][k]))))))],
 ["coverage and interval widths are valid",families.every(x=>["inDomain","shifted"].every(reg=>strategies.every(s=>horizons.every(h=>r.families[x].summary[reg].uncertainty[s][h].coverage>=0&&r.families[x].summary[reg].uncertainty[s][h].coverage<=1&&r.families[x].summary[reg].uncertainty[s][h].meanIntervalWidth>0))))],
 ["multi-horizon ensemble/current/temporal metrics present",families.every(x=>["inDomain","shifted"].every(reg=>horizons.every(h=>["ensemble","current","temporal"].every(m=>Number.isFinite(r.families[x].summary[reg].predictionRmse[h][m])))))],
 ["mixed-dynamics horizon-8 diagnostic present",["ensemble","current","temporal"].every(m=>Number.isFinite(r.mixedHorizon8Diagnosis?.shiftedHorizon8Rmse?.[m]))],
 ["limitations disclosed",Array.isArray(r.limitations)&&r.limitations.length>=5],
 ["final confirmation policy declared",r.protocol?.finalTestUsedForSelection===false&&r.protocol?.untouchedFinalTestSeedsPerFamily===96]
];
const result={schemaVersion:1,sourceCommit:r.sourceCommit,passed:checks.filter(x=>x[1]).length,total:checks.length,checks:checks.map(([name,pass])=>({name,pass})),interpretation:"Protocol integrity only. Performance and calibration gates require human inspection of the retained final-test metrics."};
fs.writeFileSync(file.replace(/\.json$/,"-audit.json"),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(result.passed!==result.total)process.exitCode=1;
