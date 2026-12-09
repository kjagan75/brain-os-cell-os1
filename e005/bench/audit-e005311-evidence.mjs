import fs from "node:fs";
const report=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const manifest=JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
const fail=m=>{throw new Error("E005.3.11 audit failed: "+m);};
const scenarios=manifest.data.scenarios, arms=["legacy","priorConfirmed","sequential"];
const rows=s=>report.episodeEvidence?.[s];
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const median=a=>{if(!a.length)return null;const x=[...a].sort((a,b)=>a-b),m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2;};
const sig=(r,a,start,end,d)=>r.armSignals[a].find(x=>x.index>=start&&x.index<end&&x.direction===d);
const count=(s,p)=>rows(s).filter(p).length;
if(JSON.stringify(report.scope.seedRange)!=="[59000,59019]"||report.scope.pairedEpisodes!==140||report.scope.detectorEpisodeRuns!==420)fail("scope");
for(const s of scenarios){const rs=rows(s);if(!Array.isArray(rs)||rs.length!==20)fail("rows "+s);const seeds=rs.map(x=>x.seed).sort((a,b)=>a-b);if(new Set(seeds).size!==20||seeds[0]!==59000||seeds[19]!==59019)fail("seeds "+s);for(const r of rs)for(const a of arms){if(!Array.isArray(r.armSignals?.[a]))fail("signals "+s+"/"+a);for(const x of r.armSignals[a])if(!Number.isInteger(x.index)||x.index<0||x.index>=60||!["residual-increase","residual-decrease"].includes(x.direction))fail("signal shape");}}
const gates={
stationaryFalseChallenge:count("stationary-noise",r=>r.armSignals.sequential.length>0),
transientFalseChallenge:count("transient-interruption",r=>r.armSignals.sequential.length>0),
contextMismatchRoutedFalseChallenge:count("context-mismatch-routed",r=>r.armSignals.sequential.length>0),
moderateShiftDetection:count("moderate-sustained-shift",r=>!!sig(r,"sequential",30,60,"residual-increase")),
nearBoundarySustainedShiftDetection:count("near-boundary-sustained-shift",r=>!!sig(r,"sequential",16,60,"residual-increase")),
intermittentBoundaryFalseChallenge:count("intermittent-boundary-shift",r=>r.armSignals.sequential.length>0),
returnToBaselineIncreaseDetection:count("return-to-baseline",r=>!!sig(r,"sequential",24,40,"residual-increase")),
returnToBaselineDecreaseDetection:count("return-to-baseline",r=>!!sig(r,"sequential",40,60,"residual-decrease"))};
const rules={
stationaryFalseChallenge:[manifest.gates.stationaryFalseChallengeEpisodesAtMost,"max"],
transientFalseChallenge:[manifest.gates.transientFalseChallengeEpisodesAtMost,"max"],
contextMismatchRoutedFalseChallenge:[manifest.gates.contextMismatchRoutedFalseChallengeEpisodesAtMost,"max"],
moderateShiftDetection:[manifest.gates.moderateShiftDetectionEpisodesAtLeast,"min"],
nearBoundarySustainedShiftDetection:[manifest.gates.nearBoundarySustainedShiftDetectionEpisodesAtLeast,"min"],
intermittentBoundaryFalseChallenge:[manifest.gates.intermittentBoundaryFalseChallengeEpisodesAtMost,"max"],
returnToBaselineIncreaseDetection:[manifest.gates.returnToBaselineIncreaseDetectionEpisodesAtLeast,"min"],
returnToBaselineDecreaseDetection:[manifest.gates.returnToBaselineDecreaseDetectionEpisodesAtLeast,"min"]};
for(const [k,v] of Object.entries(gates)){const [limit,mode]=rules[k],passed=mode==="max"?v<=limit:v>=limit;if(report.values[k]!==v||report.gates[k].actual!==v||report.gates[k].limit!==limit||report.gates[k].passed!==passed)fail("gate mismatch "+k);}
if(report.overallPass!==Object.values(report.gates).every(x=>x.passed))fail("overall pass mismatch");
const paired={};
for(const [k,s,start,end,d] of [["moderate","moderate-sustained-shift",30,60,"residual-increase"],["nearBoundary","near-boundary-sustained-shift",16,60,"residual-increase"],["returnToBaselineIncrease","return-to-baseline",24,40,"residual-increase"],["returnToBaselineDecrease","return-to-baseline",40,60,"residual-decrease"]]){
const rs=rows(s),c=rs.map(r=>sig(r,"sequential",start,end,d)?.index-start??null),p=rs.map(r=>sig(r,"priorConfirmed",start,end,d)?.index-start??null),pairs=c.map((v,i)=>({c:v,p:p[i]})).filter(x=>Number.isFinite(x.c)&&Number.isFinite(x.p)),diff=pairs.map(x=>x.c-x.p),m=mean(diff),sd=diff.length>1?Math.sqrt(diff.reduce((a,x)=>a+(x-m)**2,0)/(diff.length-1)):null,half=sd===null?null:1.96*sd/Math.sqrt(diff.length),ci=half===null?null:[m-half,m+half],stored=report.pairedLatency[k];
const result={pairedDetectionCount:pairs.length,candidateOnlyDetections:c.filter(Number.isFinite).length-pairs.length,priorOnlyDetections:p.filter(Number.isFinite).length-pairs.length,meanCandidateDelay:mean(pairs.map(x=>x.c)),meanPriorDelay:mean(pairs.map(x=>x.p)),meanPairedDelayDifference:m,medianPairedDelayDifference:median(diff),approximate95PercentMeanDifferenceCI:ci,uniquePairedDelayDifferences:[...new Set(diff)].sort((a,b)=>a-b)};
for(const f of ["pairedDetectionCount","candidateOnlyDetections","priorOnlyDetections","meanCandidateDelay","meanPriorDelay","meanPairedDelayDifference","medianPairedDelayDifference"])if(stored[f]!==result[f])fail("paired "+k+"/"+f);if(JSON.stringify(stored.approximate95PercentMeanDifferenceCI)!==JSON.stringify(ci))fail("paired "+k+"/CI");paired[k]=result;}
const near=rows("near-boundary-sustained-shift"),reverse=near.filter(r=>{const up=sig(r,"sequential",16,60,"residual-increase");return up&&r.armSignals.sequential.some(x=>x.index>up.index&&x.direction==="residual-decrease");}).length;
const audit={schemaVersion:1,milestone:"E005.3.11",status:"independent-development-evidence-audit-complete",source:{benchmarkRunId:report.provenance.workflowRunId,seedRange:report.scope.seedRange,pairedEpisodes:140,detectorEpisodeRuns:420,heldOutDataAccessed:report.scope.heldOutDataAccessed},audit:{episodeEvidenceCoveragePassed:true,gateMetricsRecomputedFromEpisodeSignals:true,pairedLatencyRecomputed:true,recomputedGates:gates,recomputedPairedLatency:paired,nearBoundaryReverseSignalEpisodes:reverse,findings:[
{id:"F1",severity:"blocking",title:"Near-boundary scenario does not represent a sustained shift",evidence:"Pinned runner generates high residuals only at indices 16–19 and 24–27; indices 28–59 return to the low regime.",consequence:"The gate can pass a detector on a transient/reverting pattern rather than a persistent shift."},
{id:"F2",severity:"major",title:"Reverse-direction response is unscored",evidence:reverse+"/20 episodes contain an increase then decrease signal (indices 27 and 35). The decrease may correctly reflect the generated return to low residuals.",consequence:"The gate does not score recovery behaviour or distinguish it from an unwanted reversal under the intended sustained-shift contract."},
{id:"F3",severity:"major",title:"Candidate is slower on moderate sustained shifts",evidence:"Mean detection delay is 9 observations versus 5 for prior-confirmed; candidate-minus-prior is +4.",consequence:"No latency or non-inferiority limit exists in the acceptance gates."},
{id:"F4",severity:"major",title:"Paired intervals are zero-width",evidence:"Paired differences are constant across all 20 seeds for moderate and return-to-baseline cases.",consequence:"Intervals are descriptive of this fixture, not evidence of population-level uncertainty."},
{id:"F5",severity:"major",title:"Original validator does not independently derive gates",evidence:"It checks summary consistency and signal-array presence but does not recalculate gate counts from episodeEvidence.",consequence:"A self-consistent incorrect summary could pass the original validator."}]},decision:{integrationReady:false,mergeAuthorized:false,newBenchmarkAuthorized:false,recommendation:"Correct scenario semantics; add recovery/reversal and latency criteria; independently recompute gates from episode evidence before proposing a fresh development evaluation."}};
fs.writeFileSync(process.argv[4]??"e005.3.11-independent-evidence-audit.json",JSON.stringify(audit,null,2)+"\n");
process.stdout.write(JSON.stringify({status:audit.status,gates,reversedNearBoundaryEpisodes:reverse,findings:audit.audit.findings.map(x=>x.id+": "+x.title)},null,2)+"\n");
