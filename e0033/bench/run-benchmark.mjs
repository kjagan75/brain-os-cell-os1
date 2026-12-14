import {runRevisionEpisode} from "../src/hypothesis-revision.mjs";
const seeds=Array.from({length:200},(_,i)=>33001+i);
const started=performance.now();
const results=seeds.map(seed=>runRevisionEpisode({seed,noiseStd:0.15,revisionThreshold:0.6}));
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const deltas=results.map(r=>Number(r.learnedCorrect)-Number(r.closedSetCorrect));
const d=mean(deltas),variance=mean(deltas.map(x=>(x-d)**2)),se=Math.sqrt(variance/deltas.length);
const counts=Object.fromEntries(["positive_slope","negative_slope","quadratic","constant_zero"].map(id=>[id,results.filter(r=>r.hiddenHypothesis===id).length]));
const report={
 experiment:"E003.3 hypothesis revision under model misspecification",
 preregistration:{seeds,noiseStd:0.15,revisionThreshold:0.6,hiddenModelBalance:counts,initialHypotheses:["y=x","y=-x"],boundedDiscoveryGrammar:["y=x^2","y=0"],primaryMetric:"correct identification of hidden model",control:"closed-set agent restricted to initial hypotheses"},
 summary:{
  episodes:results.length,modelCounts:counts,
  revisionRate:mean(results.map(r=>Number(r.revisionTriggered))),
  revisedAgentAccuracy:mean(results.map(r=>Number(r.learnedCorrect))),
  closedSetAccuracy:mean(results.map(r=>Number(r.closedSetCorrect))),
  pairedAccuracyDifference:d,paired95Ci:{lower:d-1.96*se,upper:d+1.96*se},
  elapsedMs:performance.now()-started,peakRssBytes:process.memoryUsage().rss,heapUsedBytes:process.memoryUsage().heapUsed
 },
 perSeed:results.map(({seed,hiddenHypothesis,revisionTriggered,preferredHypothesis,learnedCorrect,closedSetPrediction,closedSetCorrect})=>({seed,hiddenHypothesis,revisionTriggered,preferredHypothesis,learnedCorrect,closedSetPrediction,closedSetCorrect}))
};
report.acceptance={passed:report.summary.revisedAgentAccuracy>=report.summary.closedSetAccuracy+0.10&&report.summary.paired95Ci.lower>0&&Object.values(counts).every(n=>n===50),rule:"At least 10 percentage-point accuracy gain over closed-set control, paired 95% normal-approximation CI lower bound > 0, and 50 episodes per hidden model.",caveat:"The model-revision grammar is bounded and known to the agent; this is not open-ended theory invention."};
process.stdout.write(JSON.stringify(report,null,2)+"\n");
if(!report.acceptance.passed)process.exitCode=1;
