import {runHypothesisEpisode} from "../src/hypothesis-experiment.mjs";
const seeds=Array.from({length:200},(_,i)=>24001+i);
const started=performance.now();
const results=seeds.map(seed=>runHypothesisEpisode({seed,noiseStd:0.35}));
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const deltas=results.map(r=>Number(r.learnedCorrect)-Number(r.randomCorrect));
const d=mean(deltas), variance=mean(deltas.map(x=>(x-d)**2)), se=Math.sqrt(variance/deltas.length);
const report={
 experiment:"E003.2 hypothesis-driven experimentation",
 preregistration:{seeds,noiseStd:0.35,candidates:[-1,0,1],hypotheses:["y=x","y=-x"],hiddenHypothesisAssignment:"balanced by seed parity: 100 H+ and 100 H-",primaryMetric:"correct identification of hidden hypothesis after one observation",baseline:"randomly select one of the three candidate experiments",secondaryControl:"fixed x=0 uninformative experiment"},
 summary:{
  episodes:results.length,
  discriminatingAccuracy:mean(results.map(r=>Number(r.learnedCorrect))),
  randomAccuracy:mean(results.map(r=>Number(r.randomCorrect))),
  fixedAccuracy:mean(results.map(r=>Number(r.fixedCorrect))),
  pairedAccuracyDifference:d,
  paired95Ci:{lower:d-1.96*se,upper:d+1.96*se},
  elapsedMs:performance.now()-started,
  peakRssBytes:process.memoryUsage().rss,
  heapUsedBytes:process.memoryUsage().heapUsed
 },
 perSeed:results.map(({seed,hiddenHypothesis,selectedExperiment,learnedCorrect,randomExperiment,randomCorrect,fixedCorrect})=>({seed,hiddenHypothesis,selectedExperiment,learnedCorrect,randomExperiment,randomCorrect,fixedCorrect}))
};
report.acceptance={
 passed:report.summary.discriminatingAccuracy>=report.summary.randomAccuracy+0.10 && report.summary.paired95Ci.lower>0,
 rule:"At least 10 percentage-point accuracy gain over random experiment selection and paired 95% normal-approximation CI lower bound > 0",
 caveat:"A small synthetic two-model discrimination task; not evidence of broad scientific reasoning."
};
process.stdout.write(JSON.stringify(report,null,2)+"\n");
if(!report.acceptance.passed) process.exitCode=1;
