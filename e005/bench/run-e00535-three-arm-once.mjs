import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BidirectionalPageHinkleyResidualDetector, ConfirmedResidualShiftDetector } from "../../brain-os/learning/sequential-drift-detector.mjs";
import { PriorConfirmedResidualShiftDetector } from "./prior-confirmed-detector.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(here, "e005.3.5-three-arm-manifest.json");
const manifestText = fs.readFileSync(manifestPath, "utf8");
const manifest = JSON.parse(manifestText);
const [seedStart, seedEnd] = manifest.data.developmentSeeds;
const expectedScenarios = ["stationary-noise","moderate-shift","transient-interruption","context-mismatch","return-to-baseline"];
const preflightOnly = process.argv.includes("--preflight");
if (manifest.approval?.status !== "explicitly-approved") throw new Error("Explicit approval record required");
if (seedStart !== 57000 || seedEnd !== 57019 || manifest.execution.seedRange.join(":") !== "57000:57019") {
  throw new Error("Runner is permanently pinned to approved seed range 57000–57019");
}
if (JSON.stringify(manifest.data.scenarios) !== JSON.stringify(expectedScenarios)) throw new Error("Scenario set mismatch");
if (manifest.data.pairedEpisodes !== 100 || manifest.data.detectorEpisodeRuns !== 300) throw new Error("Frozen episode counts mismatch");
if (manifest.protocol.noTuning !== true || manifest.protocol.noHeldOutAcceptance !== true
  || manifest.protocol.noRetriesRerunsOrSeedReplacement !== true) throw new Error("Required guardrails missing");
if (manifest.comparison.primaryLatencyComparator !== "current-sequential-evidence-detector versus prior-confirmed-detector-0878c56") {
  throw new Error("Primary comparator mismatch");
}
if (process.env.GITHUB_RUN_ATTEMPT && Number(process.env.GITHUB_RUN_ATTEMPT) !== 1) {
  throw new Error("One-shot comparison cannot run on an attempt other than 1");
}
if (preflightOnly) {
  if (!["approved-ready","completed-development-diagnostic"].includes(manifest.status)) {
    throw new Error("Manifest status is not eligible for non-consuming preflight");
  }
  console.log(JSON.stringify({preflight:true,status:manifest.status,executionAllowed:manifest.executionAllowed,
    seedRange:[seedStart,seedEnd],pairedEpisodes:manifest.data.pairedEpisodes,
    detectorEpisodeRuns:manifest.data.detectorEpisodeRuns,arms:manifest.data.detectorArms}));
  process.exit(0);
}
if (manifest.status !== "approved-ready" || manifest.executionAllowed !== true) {
  throw new Error("One-shot execution is closed or not authorised");
}
const config = manifest.detectorConfig;
const armNames = ["legacy","priorConfirmed","sequential"];
const inputDigest = crypto.createHash("sha256");

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
}
function low(random) { return 0.04 + random() * 0.14; }
function moderate(random) { return 0.28 + random() * 0.14; }
function high(random) { return 0.72 + random() * 0.16; }
function makeEpisode(scenario, seed) {
  const offset = {"stationary-noise":11,"moderate-shift":23,"transient-interruption":37,
    "context-mismatch":53,"return-to-baseline":71}[scenario];
  const random = makeRandom((seed ^ Math.imul(offset, 0x9e3779b9)) >>> 0);
  const observations = [];
  for (let index=0; index<manifest.data.stepsPerEpisode; index+=1) {
    if (scenario === "context-mismatch") {
      const context = index < 20 || index >= 40 ? "region-a" : "region-b";
      observations.push({index,context,residual:context==="region-a"?low(random):0.62+random()*0.16});
      continue;
    }
    let residual;
    if (scenario === "moderate-shift") residual = index < 30 ? low(random) : moderate(random);
    else if (scenario === "transient-interruption") residual = index >= 20 && index < 25 ? high(random) : low(random);
    else if (scenario === "return-to-baseline") residual = index >= 20 && index < 40 ? moderate(random) : low(random);
    else residual = low(random);
    observations.push({index,context:"region-a",residual});
  }
  return observations;
}
function makeDetector(arm) {
  if (arm === "legacy") return new BidirectionalPageHinkleyResidualDetector(config.legacy);
  if (arm === "priorConfirmed") return new PriorConfirmedResidualShiftDetector(config.priorConfirmed);
  if (arm === "sequential") return new ConfirmedResidualShiftDetector(config.sequential);
  throw new Error("Unknown detector arm: "+arm);
}
function runDetector(arm, observations, scenario, sharedState=false) {
  const instances = new Map(), signals=[];
  const getDetector = context => {
    const key = sharedState ? "__shared__" : context;
    if (!instances.has(key)) instances.set(key,makeDetector(arm));
    return instances.get(key);
  };
  for (const observation of observations) {
    if (scenario==="transient-interruption" && observation.index===25) {
      for (const detector of instances.values()) detector.reset();
    }
    const detector=getDetector(observation.context);
    const result=detector.update(observation.residual);
    if (result.signal) {
      signals.push({index:observation.index,context:observation.context,direction:result.direction??null});
      if (arm==="legacy") detector.reset();
    }
  }
  return {signals,detectorInstances:instances.size};
}
function delayFor(signals, start, end, direction) {
  const signal=signals.find(item=>item.index>=start&&item.index<end&&item.direction===direction);
  return signal ? signal.index-start : null;
}
function avg(values) { return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null; }
function median(values) {
  if (!values.length) return null;
  const sorted=[...values].sort((a,b)=>a-b), mid=Math.floor(sorted.length/2);
  return sorted.length%2 ? sorted[mid] : (sorted[mid-1]+sorted[mid])/2;
}
function pairedStats(candidate, prior) {
  const pairs=candidate.map((value,index)=>({candidate:value,prior:prior[index]}))
    .filter(pair=>Number.isFinite(pair.candidate)&&Number.isFinite(pair.prior));
  const differences=pairs.map(pair=>pair.candidate-pair.prior);
  const mean=avg(differences);
  const sd=differences.length>1 ? Math.sqrt(differences.reduce((sum,value)=>sum+(value-mean)**2,0)/(differences.length-1)) : null;
  const halfWidth=sd===null?null:1.96*sd/Math.sqrt(differences.length);
  return {
    pairedDetectionCount:pairs.length,
    candidateOnlyDetections:candidate.filter(Number.isFinite).length-pairs.length,
    priorOnlyDetections:prior.filter(Number.isFinite).length-pairs.length,
    meanCandidateDelay:avg(pairs.map(x=>x.candidate)),
    meanPriorDelay:avg(pairs.map(x=>x.prior)),
    meanPairedDelayDifference:mean,
    medianPairedDelayDifference:median(differences),
    approximate95PercentMeanDifferenceCI:halfWidth===null?null:[mean-halfWidth,mean+halfWidth],
    interpretation:"Negative candidate-minus-prior values mean the current sequential detector is faster."
  };
}
const episodesByScenario=Object.fromEntries(expectedScenarios.map(s=>[s,[]]));
for(let seed=seedStart;seed<=seedEnd;seed+=1) {
  for(const scenario of expectedScenarios) {
    const observations=makeEpisode(scenario,seed);
    inputDigest.update(JSON.stringify({seed,scenario,observations}));
    const arms={};
    for(const arm of armNames) arms[arm]=runDetector(arm,observations,scenario,false);
    const sharedDiagnostic=scenario==="context-mismatch"
      ? Object.fromEntries(armNames.map(arm=>[arm,runDetector(arm,observations,scenario,true).signals]))
      : null;
    episodesByScenario[scenario].push({seed,arms,sharedDiagnostic});
  }
}
function summarizeScenario(scenario,episodes) {
  const summary={scenario,episodes:episodes.length,arms:{}};
  for(const arm of armNames) {
    const rows=episodes.map(x=>x.arms[arm]);
    const falseEpisodes=rows.filter(x=>x.signals.length>0).length;
    const item={episodesWithAnySignal:falseEpisodes,totalSignals:rows.reduce((n,x)=>n+x.signals.length,0)};
    if(scenario==="moderate-shift") {
      const delays=rows.map(x=>delayFor(x.signals,30,60,"residual-increase"));
      item.detectionEpisodes=delays.filter(Number.isFinite).length;
      item.meanDetectionDelay=avg(delays.filter(Number.isFinite));
      item.medianDetectionDelay=median(delays.filter(Number.isFinite));
      item.delaysBySeed=episodes.map((episode,index)=>({seed:episode.seed,delay:delays[index]}));
    }
    if(scenario==="return-to-baseline") {
      const up=rows.map(x=>delayFor(x.signals,20,40,"residual-increase"));
      const down=rows.map(x=>delayFor(x.signals,40,60,"residual-decrease"));
      item.increaseDetectionEpisodes=up.filter(Number.isFinite).length;
      item.decreaseDetectionEpisodes=down.filter(Number.isFinite).length;
      item.meanIncreaseDelay=avg(up.filter(Number.isFinite));
      item.meanDecreaseDelay=avg(down.filter(Number.isFinite));
      item.medianIncreaseDelay=median(up.filter(Number.isFinite));
      item.medianDecreaseDelay=median(down.filter(Number.isFinite));
      item.increaseDelaysBySeed=episodes.map((episode,index)=>({seed:episode.seed,delay:up[index]}));
      item.decreaseDelaysBySeed=episodes.map((episode,index)=>({seed:episode.seed,delay:down[index]}));
    }
    if(scenario==="context-mismatch") {
      item.routedFalseChallengeEpisodes=rows.filter(x=>x.signals.length>0).length;
      item.sharedStateDiagnosticEpisodes=episodes.filter(x=>x.sharedDiagnostic[arm].length>0).length;
      item.sharedStateDiagnosticSignals=episodes.reduce((n,x)=>n+x.sharedDiagnostic[arm].length,0);
    }
    summary.arms[arm]=item;
  }
  if(scenario==="moderate-shift") {
    summary.pairedLatency={currentVsPrior:pairedStats(
      summary.arms.sequential.delaysBySeed.map(x=>x.delay),
      summary.arms.priorConfirmed.delaysBySeed.map(x=>x.delay))};
  }
  if(scenario==="return-to-baseline") {
    summary.pairedLatency={
      increaseCurrentVsPrior:pairedStats(summary.arms.sequential.increaseDelaysBySeed.map(x=>x.delay),
        summary.arms.priorConfirmed.increaseDelaysBySeed.map(x=>x.delay)),
      decreaseCurrentVsPrior:pairedStats(summary.arms.sequential.decreaseDelaysBySeed.map(x=>x.delay),
        summary.arms.priorConfirmed.decreaseDelaysBySeed.map(x=>x.delay))
    };
  }
  return summary;
}
const summaries=expectedScenarios.map(s=>summarizeScenario(s,episodesByScenario[s]));
const byName=Object.fromEntries(summaries.map(x=>[x.scenario,x]));
const current=arm=>"sequential";
const gates={
  stationaryFalseChallenge:{actual:byName["stationary-noise"].arms.sequential.episodesWithAnySignal,maximum:manifest.gates.stationaryFalseChallengeEpisodesAtMost},
  transientFalseChallenge:{actual:byName["transient-interruption"].arms.sequential.episodesWithAnySignal,maximum:manifest.gates.transientFalseChallengeEpisodesAtMost},
  contextMismatchRoutedFalseChallenge:{actual:byName["context-mismatch"].arms.sequential.routedFalseChallengeEpisodes,maximum:manifest.gates.contextMismatchRoutedFalseChallengeEpisodesAtMost},
  moderateShiftDetection:{actual:byName["moderate-shift"].arms.sequential.detectionEpisodes,minimum:manifest.gates.moderateShiftDetectionEpisodesAtLeast},
  returnToBaselineIncreaseDetection:{actual:byName["return-to-baseline"].arms.sequential.increaseDetectionEpisodes,minimum:manifest.gates.returnToBaselineIncreaseDetectionEpisodesAtLeast},
  returnToBaselineDecreaseDetection:{actual:byName["return-to-baseline"].arms.sequential.decreaseDetectionEpisodes,minimum:manifest.gates.returnToBaselineDecreaseDetectionEpisodesAtLeast}
};
const gateResults=Object.fromEntries(Object.entries(gates).map(([name,gate])=>[name,
  Object.hasOwn(gate,"maximum")?gate.actual<=gate.maximum:gate.actual>=gate.minimum]));
const report={
  schemaVersion:1,
  experiment:manifest.experiment,
  status:"development-diagnostic-complete",
  overallPass:Object.values(gateResults).every(Boolean),
  scope:{seedRange:[seedStart,seedEnd],seeds:seedEnd-seedStart+1,scenarios:expectedScenarios,
    episodesPerScenario:manifest.data.episodesPerScenario,pairedEpisodes:manifest.data.pairedEpisodes,
    detectorArms:manifest.data.detectorArms,detectorEpisodeRuns:manifest.data.detectorEpisodeRuns,
    heldOutAcceptanceAccessed:false,learningPoliciesExecuted:false,knowledgeRevisionsPossible:false,tuningDuringRun:false,
    rerunsOrSeedReplacement:false},
  provenance:{workflowRunId:process.env.GITHUB_RUN_ID??null,runAttempt:Number(process.env.GITHUB_RUN_ATTEMPT??1),
    sourceCommit:process.env.GITHUB_SHA??null,priorDetectorCommit:"0878c56",
    priorDetectorSource:"e005/bench/prior-confirmed-detector.mjs",
    priorDetectorSourceSha256:crypto.createHash("sha256").update(fs.readFileSync(path.join(here,"prior-confirmed-detector.mjs"))).digest("hex"),
    manifestSha256:crypto.createHash("sha256").update(manifestText).digest("hex"),inputSha256:inputDigest.digest("hex")},
  detectorConfiguration:config,
  summaries,
  gates:Object.fromEntries(Object.entries(gates).map(([name,gate])=>[name,{...gate,passed:gateResults[name]}])),
  episodeEvidence:Object.fromEntries(expectedScenarios.map(s=>[s,episodesByScenario[s]]))
};
if(Object.values(episodesByScenario).some(rows=>rows.length!==20)) throw new Error("Episode completeness failure");
if(report.scope.pairedEpisodes!==20*5||report.scope.detectorEpisodeRuns!==20*5*3) throw new Error("Paired run count mismatch");
const outputDir=path.join(here,"output");
fs.mkdirSync(outputDir,{recursive:true});
const outputPath=path.join(outputDir,"e005.3.5-three-arm-57000-57019.json");
fs.writeFileSync(outputPath,JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({status:report.status,overallPass:report.overallPass,seedRange:report.scope.seedRange,
  pairedEpisodes:report.scope.pairedEpisodes,detectorEpisodeRuns:report.scope.detectorEpisodeRuns,
  summaries:report.summaries.map(({scenario,episodes,arms,pairedLatency})=>({scenario,episodes,arms,pairedLatency})),
  gates:report.gates,outputPath},null,2));
