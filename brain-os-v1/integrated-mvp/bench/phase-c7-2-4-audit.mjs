import fs from "node:fs";
const file=process.argv[2];if(!file)throw new Error("benchmark path required");
const r=JSON.parse(fs.readFileSync(file,"utf8")),families=["delayed-memory","threshold-switch","mixed-dynamics"],horizons=[1,2,4,8],folds=families.flatMap(x=>r.families?.[x]?.foldsDetail??[]);
const ids=folds.flatMap(f=>r.mode==="development"?Object.values(f.seedPartition??{}).flat():f.seedPartition?.evaluation??[]);
const checks=[
 ["schema, mode and exact source commit",r.schemaVersion===2&&["development","confirmation"].includes(r.mode)&&/^[0-9a-f]{40}$/i.test(r.sourceCommit??"")],
 ["three expected mechanism families",families.every(x=>r.families?.[x])&&Object.keys(r.families).length===3],
 ["24 folds and 96 evaluation seeds per family",families.every(x=>r.families[x].folds===24&&r.families[x].untouchedEvaluationSeeds===96&&r.families[x].foldsDetail.length===24)],
 ["evaluation seeds globally disjoint",ids.length===new Set(ids).size],
 ["paired in-domain and shifted evaluation seeds",folds.every(f=>JSON.stringify(f.seedPartition.evaluation)===JSON.stringify(f.regimes.inDomain.evaluationSeeds)&&JSON.stringify(f.seedPartition.evaluation)===JSON.stringify(f.regimes.shifted.evaluationSeeds))],
 ["all model candidates passed into evaluation are finite and conditioned",folds.every(f=>Number.isFinite(f.selected.conditionNumber)&&f.selected.conditionNumber>0&&f.candidateCount>=1)],
 ["multi-horizon validation stability retained",r.mode!=="development"||folds.every(f=>horizons.every(h=>Number.isFinite(f.selected.validation.byH[h].rmse)&&f.selected.validation.byH[h].unstableRollouts===0))],
 ["selected model metrics present",families.every(x=>["inDomain","shifted"].every(reg=>horizons.every(h=>["rmse","coverage","effectiveCoverage","meanIntervalWidth","unstableRollouts","totalRollouts"].every(k=>Number.isFinite(r.families[x].summary[reg].selected[h][k])))))],
 ["selected candidate identity is explicit and parity is checked against its matching current, temporal or ensemble baseline",folds.every(f=>f.selectedIdentity&&f.baselineIdentities&&["inDomain","shifted"].every(reg=>f.regimes[reg].perSeed.every(seed=>Array.isArray(seed.candidateParity?.matchingBaselines)&&seed.candidateParity.matchingBaselines.length>0&&seed.candidateParity.matchingBaselines.every(name=>horizons.every(h=>Math.abs(seed.candidateParity.byBaseline[name][h].rmseDelta)<1e-12&&seed.candidateParity.byBaseline[name][h].totalRolloutsEqual&&seed.candidateParity.byBaseline[name][h].unstableRolloutsEqual)))))],
 ["ensemble/current/temporal baseline metrics present",families.every(x=>["inDomain","shifted"].every(reg=>horizons.every(h=>["ensemble","current","temporal"].every(b=>Number.isFinite(r.families[x].summary[reg].baselines[h][b].unstableRollouts)))))],
 ["limitations and paired-seed protocol disclosed",Array.isArray(r.limitations)&&r.limitations.length>=4&&r.protocol.pairedInDomainAndShifted===true],
 ["development and confirmation seed namespaces are separate",r.protocol.developmentSeedNamespace==="13,000,000+"&&r.protocol.confirmationSeedNamespace==="11,000,000+"],
 ["mode-specific seed protocol and frozen model provenance",r.mode==="development"?folds.every(f=>f.seedPartition.train.length===4&&f.seedPartition.validation.length===2&&f.seedPartition.calibration.length===2&&f.seedPartition.evaluation.length===4&&f.frozenModel?.schemaVersion===1):r.protocol.modelAndCalibrationFrozen===true&&/^[0-9a-f]{40}$/i.test(r.frozenFromCommit??"")&&folds.every(f=>Object.keys(f.seedPartition).length===1&&f.seedPartition.evaluation.length===4)]
];
const invalidSelectedMetrics=folds.flatMap((f,fi)=>["inDomain","shifted"].flatMap(reg=>f.regimes[reg].perSeed.flatMap((seed,si)=>horizons.flatMap(h=>["rmse","coverage","effectiveCoverage","meanIntervalWidth","unstableRollouts","totalRollouts"].filter(k=>!Number.isFinite(seed.selected[h]?.[k])).map(k=>({fold:f.fold,regime:reg,seedIndex:si,horizon:h,metric:k,selectedIdentity:f.selectedIdentity,baselineIdentities:f.baselineIdentities,metrics:seed.selected[h]}))))));
const integrity=checks.every(x=>x[1]),gates=[];
if(r.mode==="confirmation"&&integrity)for(const family of families)for(const h of horizons){
 const m=r.families[family].summary.shifted.selected[h],baseline=["ensemble","current","temporal"].map(b=>r.families[family].summary.shifted.baselines[h][b].rmse).filter(Number.isFinite),best=baseline.length?Math.min(...baseline):null;
 gates.push({name:`${family} shifted h${h} coverage 85–95%`,pass:m.coverage>=.85&&m.coverage<=.95,actual:m.coverage});
 gates.push({name:`${family} shifted h${h} coverage at least 80%`,pass:m.coverage>=.8,actual:m.coverage});
 gates.push({name:`${family} shifted h${h} no unstable selected rollouts`,pass:m.unstableRollouts===0,actual:m.unstableRollouts});
 gates.push({name:`${family} shifted h${h} RMSE within 5% of best baseline`,pass:best!==null&&m.rmse<=best*1.05,actual:{selected:m.rmse,bestBaseline:best}});
}
const result={schemaVersion:1,diagnostics:{invalidSelectedMetrics:invalidSelectedMetrics.slice(0,40),invalidSelectedMetricCount:invalidSelectedMetrics.length},sourceCommit:r.sourceCommit,frozenFromCommit:r.frozenFromCommit??null,mode:r.mode,integrity:{passed:checks.filter(x=>x[1]).length,total:checks.length,checks:checks.map(([name,pass])=>({name,pass}))},performanceGates:{applicable:r.mode==="confirmation",passed:gates.filter(x=>x.pass).length,total:gates.length,gates},interpretation:r.mode==="development"?"Development evidence only. Tune on development data, then freeze this artifact before running confirmation mode.":"Confirmation gates passed only if every coverage, stability and multi-horizon competitiveness check passes."};
fs.writeFileSync(file.replace(/\.json$/,"-audit.json"),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));if(!integrity||(r.mode==="confirmation"&&!gates.every(x=>x.pass)))process.exitCode=1;
