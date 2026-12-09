import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(here,"e005.3.10-development-manifest.json"),"utf8"));
const report=JSON.parse(fs.readFileSync(path.join(here,"output","e005.3.10-development-59000-59019.json"),"utf8"));
const fail=m=>{throw new Error("E005.3.10 report validation failed: "+m);};
if(report.schemaVersion!==1||report.experiment!==manifest.experiment||report.status!=="development-diagnostic-complete") fail("identity/status");
if(JSON.stringify(report.scope.seedRange)!==JSON.stringify([59000,59019])) fail("seed range");
if(report.scope.pairedEpisodes!==140||report.scope.detectorEpisodeRuns!==420||report.scope.detectorArms!==3||report.scope.scenarios!==7) fail("scope counts");
if(report.scope.heldOutDataAccessed!==false||report.scope.learningPoliciesExecuted!==false||report.scope.knowledgeRevisionsPossible!==false||report.scope.tuningDuringRun!==false||report.scope.retriesOrReruns!==false||report.scope.seedReplacement!==false) fail("scope guardrail");
if(report.provenance.runAttempt!==1) fail("run attempt");
for(const scenario of manifest.data.scenarios){
 const rows=report.episodeEvidence[scenario];
 if(!Array.isArray(rows)||rows.length!==20) fail("episode evidence "+scenario);
 const seeds=rows.map(x=>x.seed).sort((a,b)=>a-b);
 if(seeds[0]!==59000||seeds[19]!==59019||new Set(seeds).size!==20) fail("seed coverage "+scenario);
 for(const row of rows) for(const arm of ["legacy","priorConfirmed","sequential"]) if(!Array.isArray(row.armSignals?.[arm])) fail("arm signals "+scenario+"/"+arm);
}
const expected=["stationaryFalseChallenge","transientFalseChallenge","contextMismatchRoutedFalseChallenge","moderateShiftDetection","nearBoundarySustainedShiftDetection","intermittentBoundaryFalseChallenge","returnToBaselineIncreaseDetection","returnToBaselineDecreaseDetection"].sort();
if(JSON.stringify(Object.keys(report.gates).sort())!==JSON.stringify(expected)) fail("exact eight-gate set");
for(const [name,gate] of Object.entries(report.gates)){
 if(typeof gate.actual!=="number"||typeof gate.limit!=="number"||typeof gate.passed!=="boolean") fail("gate fields "+name);
 const max=name.toLowerCase().includes("falsechallenge");
 const recomputed=max?gate.actual<=gate.limit:gate.actual>=gate.limit;
 if(gate.passed!==recomputed) fail("gate recomputation "+name);
}
const expectedActuals={
 stationaryFalseChallenge:report.values.stationaryFalseChallenge,
 transientFalseChallenge:report.values.transientFalseChallenge,
 contextMismatchRoutedFalseChallenge:report.values.contextMismatchRoutedFalseChallenge,
 moderateShiftDetection:report.values.moderateShiftDetection,
 nearBoundarySustainedShiftDetection:report.values.nearBoundarySustainedShiftDetection,
 intermittentBoundaryFalseChallenge:report.values.intermittentBoundaryFalseChallenge,
 returnToBaselineIncreaseDetection:report.values.returnToBaselineIncreaseDetection,
 returnToBaselineDecreaseDetection:report.values.returnToBaselineDecreaseDetection
};
for(const [name,actual] of Object.entries(expectedActuals)) if(report.gates[name].actual!==actual) fail("gate evidence mismatch "+name);
for(const scenario of manifest.data.scenarios){
 const summaries=report.armSummaries?.[scenario];
 if(!summaries) fail("missing arm summaries "+scenario);
 for(const arm of ["legacy","priorConfirmed","sequential"]) if(summaries[arm]?.episodes!==20||typeof summaries[arm].episodesWithAnySignal!=="number") fail("incomplete arm summary "+scenario+"/"+arm);
}
for(const key of ["moderate","nearBoundary","returnToBaselineIncrease","returnToBaselineDecrease"]){
 const p=report.pairedLatency?.[key];
 if(!p||typeof p.pairedDetectionCount!=="number"||!Object.hasOwn(p,"meanPairedDelayDifference")||!Object.hasOwn(p,"approximate95PercentMeanDifferenceCI")) fail("missing paired latency evidence "+key);
}
const pass=Object.values(report.gates).every(x=>x.passed);
if(report.overallPass!==pass) fail("overall pass recomputation");
process.stdout.write(JSON.stringify({reportValidated:true,overallPass:pass,seedRange:report.scope.seedRange,pairedEpisodes:140,detectorEpisodeRuns:420,gates:report.gates},null,2)+"\n");
