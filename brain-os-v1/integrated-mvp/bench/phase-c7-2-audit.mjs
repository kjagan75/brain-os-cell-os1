import fs from "node:fs";
const path=process.argv[2];if(!path)throw new Error("benchmark JSON path required");
const r=JSON.parse(fs.readFileSync(path,"utf8"));const names=Object.keys(r.families);const checks=[
 ["24 predeclared seeds per family",r.seeds===24&&names.every(n=>r.families[n].seeds===24)],
 ["three distinct transition families",names.length>=3],
 ["multi-horizon errors reported",names.every(n=>[1,2,4,8].every(h=>Number.isFinite(r.families[n].meanHorizonRmse[h])))],
 ["uncertainty coverage reported",names.every(n=>r.families[n].meanIntervalCoverage>=0&&r.families[n].meanIntervalCoverage<=1)],
 ["limitations explicitly disclosed",Array.isArray(r.limitations)&&r.limitations.length>=3]
];const report={schemaVersion:1,passed:checks.filter(x=>x[1]).length,total:checks.length,checks:checks.map(([name,pass])=>({name,pass})),interpretation:"Audit checks benchmark integrity and metric presence, not that the learner beats every family or achieves calibrated coverage."};
const dest=path.replace(/\.json$/,"-audit.json");fs.writeFileSync(dest,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(report.passed!==report.total)process.exitCode=1;
