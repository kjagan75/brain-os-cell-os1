import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BidirectionalPageHinkleyResidualDetector, ConfirmedResidualShiftDetector } from "../../brain-os/learning/sequential-drift-detector.mjs";
import { PriorConfirmedResidualShiftDetector } from "./prior-confirmed-detector.mjs";

const here=path.dirname(fileURLToPath(import.meta.url));
const readJson=p=>JSON.parse(fs.readFileSync(path.join(here,p),"utf8"));
const manifestText=fs.readFileSync(path.join(here,"e005.3.10-development-manifest.json"),"utf8");
const manifest=JSON.parse(manifestText);
const approval=readJson("e005.3.10-approval.json");
const candidate=readJson("candidate-sequential-development.json");
const expectedScenarios=["stationary-noise","transient-interruption","context-mismatch-routed","moderate-sustained-shift","near-boundary-sustained-shift","intermittent-boundary-shift","return-to-baseline"];
const preflight=process.argv.includes("--preflight");
const fixture=process.argv.includes("--fixture-test");
const [seedStart,seedEnd]=manifest.data.developmentSeeds;
const fail=m=>{throw new Error(m);};
function gitBlobSha(file){
 const bytes=fs.readFileSync(file);
 return crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])).digest("hex");
}
if(manifest.protocol?.runnerBlobSha!==gitBlobSha(fileURLToPath(import.meta.url))) fail("runner source hash does not match frozen manifest");
if(manifest.protocol?.validatorBlobSha!==gitBlobSha(path.join(here,"validate-e005310-report.mjs"))) fail("validator source hash does not match frozen manifest");
if(manifest.experiment!=="E005.3.10 corrected sequential detector paired development evaluation") fail("experiment identity mismatch");
if(approval.approvalStatus!=="explicitly-approved") fail("approval record missing");
if(JSON.stringify([seedStart,seedEnd])!=="[59000,59019]") fail("seed range mismatch");
if(JSON.stringify(manifest.data.scenarios)!==JSON.stringify(expectedScenarios)) fail("scenario list mismatch");
if(manifest.data.episodesPerScenario!==20||manifest.data.pairedEpisodes!==140||manifest.data.detectorArms!==3||manifest.data.detectorEpisodeRuns!==420) fail("episode/run count mismatch");
if(JSON.stringify(Object.keys(manifest.gates).sort())!==JSON.stringify([
"contextMismatchRoutedFalseChallengeEpisodesAtMost","intermittentBoundaryFalseChallengeEpisodesAtMost",
"moderateShiftDetectionEpisodesAtLeast","nearBoundarySustainedShiftDetectionEpisodesAtLeast",
"returnToBaselineDecreaseDetectionEpisodesAtLeast","returnToBaselineIncreaseDetectionEpisodesAtLeast",
"stationaryFalseChallengeEpisodesAtMost","transientFalseChallengeEpisodesAtMost"].sort())) fail("eight gates are not exactly frozen");
if(manifest.execution?.runAttemptMustEqual!==1||manifest.execution?.triggerToken!=="[E005-59000-ONE-SHOT]") fail("one-shot execution controls mismatch");
if(approval.restrictions?.developmentDataOnly!==true||approval.restrictions?.heldOutDataAccess!==false||approval.restrictions?.mergeAuthorized!==false) fail("approval scope mismatch");
if(candidate.driftDetectorOptions.confirmationsRequired!==2) fail("candidate confirmation configuration mismatch");
if(preflight||fixture){
  const summary={preflight:true,fixtureTest:fixture,executionAllowed:false,seedRange:[seedStart,seedEnd],scenarios:expectedScenarios.length,pairedEpisodes:140,detectorEpisodeRuns:420,gates:Object.keys(manifest.gates)};
  if(fixture){
    const cases=[
      makeEpisode("stationary-noise",59000),
      makeEpisode("near-boundary-sustained-shift",59001),
      makeEpisode("intermittent-boundary-shift",59002),
      makeEpisode("return-to-baseline",59003)
    ];
    if(cases.some(x=>x.length!==60||x.some(y=>!Number.isFinite(y.residual)||y.residual<0||y.residual>1))) fail("synthetic fixture contract failed");
    summary.fixtureStreams=cases.length;
    summary.fixtureContractPassed=true;
  }
  process.stdout.write(JSON.stringify(summary,null,2)+"\n");
  process.exit(0);
}
if(process.env.BRAIN_OS_E005310_TRIGGER!=="[E005-59000-ONE-SHOT]") fail("explicit one-shot trigger token missing");
if(Number(process.env.GITHUB_RUN_ATTEMPT??1)!==1) fail("run attempt must equal one");
if(process.env.GITHUB_EVENT_NAME!=="workflow_dispatch") fail("benchmark can only run from explicit workflow_dispatch");
if(manifest.status!=="frozen-approved-ready"||manifest.executionAllowed!==true) fail("manifest is not frozen and execution-enabled");
if(manifest.protocol?.runnerBlobSha!==process.env.EXPECTED_RUNNER_BLOB_SHA||manifest.protocol?.validatorBlobSha!==process.env.EXPECTED_VALIDATOR_BLOB_SHA) fail("runner/validator hash pin mismatch");

function rng(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}
function makeEpisode(scenario,seed){
 const random=rng((seed^Math.imul(expectedScenarios.indexOf(scenario)+1,0x9e3779b9))>>>0);
 const obs=[];
 const low=()=>0.085+random()*0.025;
 const shifted=()=>0.315+random()*0.025;
 for(let i=0;i<60;i++){
  let context="region-a",residual;
  if(scenario==="context-mismatch-routed"){
   context=i<20||i>=40?"region-a":"region-b";
   residual=context==="region-a"?low():0.68+random()*0.025;
  } else if(scenario==="moderate-sustained-shift") residual=i<30?low():0.43+random()*0.025;
  else if(scenario==="transient-interruption") residual=i>=20&&i<25?0.84+random()*0.025:low();
  else if(scenario==="near-boundary-sustained-shift") {
   const w=Math.floor((i-16)/4);
   residual=i<16?low():([0,2].includes(w)?shifted():low());
  } else if(scenario==="intermittent-boundary-shift") {
   const w=Math.floor((i-16)/4);
   residual=i<16?low():([0,4].includes(w)?shifted():low());
  } else if(scenario==="return-to-baseline") residual=i<24?low():i<40?0.43+random()*0.025:low();
  else residual=low();
  obs.push({index:i,context,residual});
 }
 return obs;
}
function makeDetector(arm,config){
 if(arm==="legacy") return new BidirectionalPageHinkleyResidualDetector(config.legacy);
 if(arm==="priorConfirmed") return new PriorConfirmedResidualShiftDetector(config.priorConfirmed);
 if(arm==="sequential") return new ConfirmedResidualShiftDetector(config.sequential);
 fail("unknown arm "+arm);
}
function runArm(arm,observations,scenario,config){
 const detectors=new Map(),signals=[];
 for(const o of observations){
  if(scenario==="transient-interruption"&&o.index===25) for(const d of detectors.values()) d.reset();
  if(!detectors.has(o.context)) detectors.set(o.context,makeDetector(arm,config));
  const result=detectors.get(o.context).update(o.residual);
  if(result.signal) signals.push({index:o.index,context:o.context,direction:result.direction??null});
  if(arm==="legacy"&&result.signal) detectors.get(o.context).reset();
 }
 return signals;
}
const arms=["legacy","priorConfirmed","sequential"];
const digest=crypto.createHash("sha256"), episodes=Object.fromEntries(expectedScenarios.map(s=>[s,[]]));
for(let seed=seedStart;seed<=seedEnd;seed++){
 for(const scenario of expectedScenarios){
  const observations=makeEpisode(scenario,seed);
  digest.update(JSON.stringify({seed,scenario,observations}));
  const armSignals=Object.fromEntries(arms.map(a=>[a,runArm(a,observations,scenario,manifest.detectorConfig)]));
  episodes[scenario].push({seed,armSignals});
 }
}
const hasSignal=(rows,arm)=>rows.filter(x=>x.armSignals[arm].length>0).length;
const detections=(rows,arm,start,end,direction)=>rows.filter(x=>x.armSignals[arm].some(s=>s.index>=start&&s.index<end&&s.direction===direction)).length;
const seq="sequential";
const values={
 stationaryFalseChallenge:hasSignal(episodes["stationary-noise"],seq),
 transientFalseChallenge:hasSignal(episodes["transient-interruption"],seq),
 contextMismatchRoutedFalseChallenge:hasSignal(episodes["context-mismatch-routed"],seq),
 moderateShiftDetection:detections(episodes["moderate-sustained-shift"],seq,30,60,"residual-increase"),
 nearBoundarySustainedShiftDetection:detections(episodes["near-boundary-sustained-shift"],seq,16,60,"residual-increase"),
 intermittentBoundaryFalseChallenge:hasSignal(episodes["intermittent-boundary-shift"],seq),
 returnToBaselineIncreaseDetection:detections(episodes["return-to-baseline"],seq,24,40,"residual-increase"),
 returnToBaselineDecreaseDetection:detections(episodes["return-to-baseline"],seq,40,60,"residual-decrease")
};
const limits=manifest.gates;
const gateDefs={
 stationaryFalseChallenge:[values.stationaryFalseChallenge,limits.stationaryFalseChallengeEpisodesAtMost,"max"],
 transientFalseChallenge:[values.transientFalseChallenge,limits.transientFalseChallengeEpisodesAtMost,"max"],
 contextMismatchRoutedFalseChallenge:[values.contextMismatchRoutedFalseChallenge,limits.contextMismatchRoutedFalseChallengeEpisodesAtMost,"max"],
 moderateShiftDetection:[values.moderateShiftDetection,limits.moderateShiftDetectionEpisodesAtLeast,"min"],
 nearBoundarySustainedShiftDetection:[values.nearBoundarySustainedShiftDetection,limits.nearBoundarySustainedShiftDetectionEpisodesAtLeast,"min"],
 intermittentBoundaryFalseChallenge:[values.intermittentBoundaryFalseChallenge,limits.intermittentBoundaryFalseChallengeEpisodesAtMost,"max"],
 returnToBaselineIncreaseDetection:[values.returnToBaselineIncreaseDetection,limits.returnToBaselineIncreaseDetectionEpisodesAtLeast,"min"],
 returnToBaselineDecreaseDetection:[values.returnToBaselineDecreaseDetection,limits.returnToBaselineDecreaseDetectionEpisodesAtLeast,"min"]
};
const gates=Object.fromEntries(Object.entries(gateDefs).map(([k,[actual,limit,mode]])=>[k,{actual,limit,passed:mode==="max"?actual<=limit:actual>=limit}]));
function mean(xs){return xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;}
function median(xs){if(!xs.length)return null;const a=[...xs].sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;}
function delay(rows,arm,start,end,direction){
 return rows.map(row=>{const signal=row.armSignals[arm].find(s=>s.index>=start&&s.index<end&&s.direction===direction);return signal?signal.index-start:null;});
}
function paired(candidateDelays,priorDelays){
 const pairs=candidateDelays.map((v,i)=>({c:v,p:priorDelays[i]})).filter(x=>Number.isFinite(x.c)&&Number.isFinite(x.p));
 const diffs=pairs.map(x=>x.c-x.p),m=mean(diffs);
 const sd=diffs.length>1?Math.sqrt(diffs.reduce((s,x)=>s+(x-m)**2,0)/(diffs.length-1)):null;
 const half=sd===null?null:1.96*sd/Math.sqrt(diffs.length);
 return {pairedDetectionCount:pairs.length,candidateOnlyDetections:candidateDelays.filter(Number.isFinite).length-pairs.length,
  priorOnlyDetections:priorDelays.filter(Number.isFinite).length-pairs.length,meanCandidateDelay:mean(pairs.map(x=>x.c)),
  meanPriorDelay:mean(pairs.map(x=>x.p)),meanPairedDelayDifference:m,medianPairedDelayDifference:median(diffs),
  approximate95PercentMeanDifferenceCI:half===null?null:[m-half,m+half],
  interpretation:"Negative candidate-minus-prior values mean the current sequential detector is faster."};
}
const eventDefinitions={
 "moderate-sustained-shift":{start:30,end:60,direction:"residual-increase"},
 "near-boundary-sustained-shift":{start:16,end:60,direction:"residual-increase"},
 "return-to-baseline-increase":{start:24,end:40,direction:"residual-increase"},
 "return-to-baseline-decrease":{start:40,end:60,direction:"residual-decrease"}
};
const armSummaries={};
for(const scenario of expectedScenarios){
 const rows=episodes[scenario];
 armSummaries[scenario]={};
 for(const arm of arms){
  const summary={episodes:rows.length,episodesWithAnySignal:hasSignal(rows,arm),totalSignals:rows.reduce((n,r)=>n+r.armSignals[arm].length,0)};
  const event=eventDefinitions[scenario];
  if(event){
   const ds=delay(rows,arm,event.start,event.end,event.direction);
   summary.detectionEpisodes=ds.filter(Number.isFinite).length;
   summary.meanDetectionDelay=mean(ds.filter(Number.isFinite));
   summary.medianDetectionDelay=median(ds.filter(Number.isFinite));
   summary.delaysBySeed=rows.map((r,i)=>({seed:r.seed,delay:ds[i]}));
  }
  if(scenario==="return-to-baseline"){
   const up=delay(rows,arm,24,40,"residual-increase");
   const down=delay(rows,arm,40,60,"residual-decrease");
   summary.increaseDetectionEpisodes=up.filter(Number.isFinite).length;
   summary.decreaseDetectionEpisodes=down.filter(Number.isFinite).length;
   summary.meanIncreaseDelay=mean(up.filter(Number.isFinite));
   summary.meanDecreaseDelay=mean(down.filter(Number.isFinite));
   summary.increaseDelaysBySeed=rows.map((r,i)=>({seed:r.seed,delay:up[i]}));
   summary.decreaseDelaysBySeed=rows.map((r,i)=>({seed:r.seed,delay:down[i]}));
  }
  armSummaries[scenario][arm]=summary;
 }
}
const pairedLatency={
 moderate:paired(delay(episodes["moderate-sustained-shift"],seq,30,60,"residual-increase"),delay(episodes["moderate-sustained-shift"],"priorConfirmed",30,60,"residual-increase")),
 nearBoundary:paired(delay(episodes["near-boundary-sustained-shift"],seq,16,60,"residual-increase"),delay(episodes["near-boundary-sustained-shift"],"priorConfirmed",16,60,"residual-increase")),
 returnToBaselineIncrease:paired(delay(episodes["return-to-baseline"],seq,24,40,"residual-increase"),delay(episodes["return-to-baseline"],"priorConfirmed",24,40,"residual-increase")),
 returnToBaselineDecrease:paired(delay(episodes["return-to-baseline"],seq,40,60,"residual-decrease"),delay(episodes["return-to-baseline"],"priorConfirmed",40,60,"residual-decrease"))
};
const report={
 schemaVersion:1,experiment:manifest.experiment,status:"development-diagnostic-complete",
 overallPass:Object.values(gates).every(x=>x.passed),
 scope:{seedRange:[seedStart,seedEnd],seeds:20,scenarios:7,episodesPerScenario:20,pairedEpisodes:140,detectorArms:3,detectorEpisodeRuns:420,
 heldOutDataAccessed:false,learningPoliciesExecuted:false,knowledgeRevisionsPossible:false,tuningDuringRun:false,retriesOrReruns:false,seedReplacement:false},
 provenance:{workflowRunId:process.env.GITHUB_RUN_ID??null,runAttempt:Number(process.env.GITHUB_RUN_ATTEMPT??1),sourceCommit:process.env.GITHUB_SHA??null,
 manifestSha256:crypto.createHash("sha256").update(manifestText).digest("hex"),
 candidateConfigSha256:crypto.createHash("sha256").update(fs.readFileSync(path.join(here,"candidate-sequential-development.json"))).digest("hex"),
 priorDetectorSha256:crypto.createHash("sha256").update(fs.readFileSync(path.join(here,"prior-confirmed-detector.mjs"))).digest("hex"),
 inputSha256:digest.digest("hex")},
 gates,values,armSummaries,pairedLatency,episodeEvidence:episodes,
 armDefinitions:{legacy:"bidirectional Page-Hinkley historical reference",priorConfirmed:"historical confirmed detector pinned to 0878c56",sequential:"current two-of-three sequential evidence candidate"}
};
const out=path.join(here,"output","e005.3.10-development-59000-59019.json");
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify(report,null,2)+"\n");
process.stdout.write(JSON.stringify({status:report.status,overallPass:report.overallPass,scope:report.scope,gates:report.gates,reportPath:out},null,2)+"\n");
