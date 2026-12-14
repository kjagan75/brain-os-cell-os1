import fs from "node:fs";
const file=process.argv[2];if(!file)throw new Error("benchmark path required");
const r=JSON.parse(fs.readFileSync(file,"utf8")),families=["delayed-memory","threshold-switch","mixed-dynamics"],horizons=[1,2,4,8],folds=families.flatMap(x=>r.families?.[x]?.foldsDetail??[]),seedIds=folds.flatMap(f=>Object.values(f.seedPartition??{}).flat());
const checks=[
 ["schema and exact source commit",r.schemaVersion===1&&/^[0-9a-f]{40}$/i.test(r.sourceCommit??"")],
 ["mode and three mechanism families",["development","confirmation"].includes(r.mode)&&families.every(x=>r.families?.[x])&&Object.keys(r.families).length===3],
 ["24 folds and 96 evaluation seeds per family",families.every(x=>r.families[x].folds===24&&r.families[x].untouchedConfirmationSeeds===96&&r.families[x].foldsDetail.length===24)],
 ["4/2/2/4 disjoint train, validation, calibration and evaluation seeds",folds.every(f=>f.seedPartition.train.length===4&&f.seedPartition.validation.length===2&&f.seedPartition.calibration.length===2&&f.seedPartition.confirmation.length===4&&new Set(Object.values(f.seedPartition).flat()).size===12)],
 ["all seed IDs globally disjoint",seedIds.length===new Set(seedIds).size],
 ["evaluation seeds paired in-domain and shifted",folds.every(f=>JSON.stringify(f.seedPartition.confirmation)===JSON.stringify(f.regimes.inDomain.confirmationSeeds)&&JSON.stringify(f.seedPartition.confirmation)===JSON.stringify(f.regimes.shifted.confirmationSeeds))],
 ["evaluation seeds excluded from calibration",folds.every(f=>f.seedPartition.confirmation.every(s=>!f.seedPartition.calibration.includes(s)))],
 ["conditioning and candidate evidence retained",folds.every(f=>Number.isFinite(f.selected.conditionNumber)&&f.selected.conditionNumber>0&&f.candidateCount>=1&&f.eligibleCandidateCount>=1)],
 ["multi-horizon validation stability evidence retained",folds.every(f=>horizons.every(h=>Number.isFinite(f.selected.validation.byH[h].rmse)&&f.selected.validation.byH[h].unstableRollouts===0))],
 ["selected model metrics present",families.every(x=>["inDomain","shifted"].every(reg=>horizons.every(h=>["rmse","coverage","meanIntervalWidth","unstableRollouts","totalRollouts"].every(k=>Number.isFinite(r.families[x].summary[reg].selected[h][k])))))],
 ["legacy current, temporal and ensemble comparison present",families.every(x=>["inDomain","shifted"].every(reg=>horizons.every(h=>["ensemble","current","temporal"].every(b=>r.families[x].summary[reg].legacy[h][b]&&Number.isFinite(r.families[x].summary[reg].legacy[h][b].unstableRollouts)))))],
 ["limitations disclosed",Array.isArray(r.limitations)&&r.limitations.length>=4],
 ["confirmation namespace remains isolated",r.mode!=="confirmation"||seedIds.every(s=>s>=6000000)]
];
const integrity=checks.every(x=>x[1]);
const gates=[];
if(r.mode==="confirmation"&&integrity){
 for(const family of families)for(const h of horizons){
  const m=r.families[family].summary.shifted.selected[h],baselines=["ensemble","current","temporal"].map(b=>r.families[family].summary.shifted.legacy[h][b].rmse).filter(Number.isFinite),best=baselines.length?Math.min(...baselines):null;
  gates.push({name:`${family} shifted h${h} coverage 85–95%`,pass:m.coverage>=.85&&m.coverage<=.95,actual:m.coverage});
  gates.push({name:`${family} shifted h${h} coverage not below 80%`,pass:m.coverage>=.8,actual:m.coverage});
  gates.push({name:`${family} shifted h${h} stable confirmation rollouts`,pass:m.unstableRollouts===0,actual:m.unstableRollouts});
  gates.push({name:`${family} shifted h${h} RMSE within 5% of best legacy candidate`,pass:best!==null&&m.rmse<=best*1.05,actual:{selected:m.rmse,bestLegacy:best}});
 }
}
const result={schemaVersion:1,sourceCommit:r.sourceCommit,mode:r.mode,integrity:{passed:checks.filter(x=>x[1]).length,total:checks.length,checks:checks.map(([name,pass])=>({name,pass}))},performanceGates:{applicable:r.mode==="confirmation",passed:gates.filter(x=>x.pass).length,total:gates.length,gates},interpretation:r.mode==="development"?"Development evaluation only. Do not treat these seeds as final confirmation; freeze model and calibration choices before confirmation mode.":(gates.every(x=>x.pass)?"All preregistered confirmation gates passed.":"At least one confirmation gate failed; do not advance.")};
const out=file.replace(/\.json$/,"-audit.json");fs.writeFileSync(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(!integrity||(r.mode==="confirmation"&&!gates.every(x=>x.pass)))process.exitCode=1;
