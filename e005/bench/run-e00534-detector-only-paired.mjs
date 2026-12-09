import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  BidirectionalPageHinkleyResidualDetector,
  ConfirmedResidualShiftDetector
} from "../../brain-os/learning/sequential-drift-detector.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const manifestPath = path.join(here, "e005.3.4-detector-only-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const [seedStart, seedEnd] = manifest.data.developmentSeeds;
if (manifest.execution.status !== "approved-ready"
  || manifest.execution.seedRange[0] !== seedStart
  || manifest.execution.seedRange[1] !== seedEnd) {
  throw new Error("Detector-only manifest authorization/range mismatch");
}
if (process.env.GITHUB_RUN_ATTEMPT && Number(process.env.GITHUB_RUN_ATTEMPT) !== 1) {
  throw new Error("One-shot detector comparison cannot be retried");
}

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
function lowResidual(random) { return 0.04 + random() * 0.14; }
function moderateResidual(random) { return 0.28 + random() * 0.14; }
function highResidual(random) { return 0.72 + random() * 0.16; }

function makeEpisode(scenario, seed) {
  const scenarioOffset = {
    "stationary-noise": 11,
    "moderate-shift": 23,
    "transient-interruption": 37,
    "context-mismatch": 53,
    "return-to-baseline": 71
  }[scenario];
  const random = makeRandom((seed ^ Math.imul(scenarioOffset, 0x9e3779b9)) >>> 0);
  const observations = [];
  for (let index = 0; index < manifest.data.stepsPerEpisode; index += 1) {
    if (scenario === "context-mismatch") {
      const context = index < 20 || index >= 40 ? "region-a" : "region-b";
      const residual = context === "region-a" ? lowResidual(random) : 0.62 + random() * 0.16;
      observations.push({ index, context, residual });
      continue;
    }
    let residual;
    if (scenario === "moderate-shift") {
      residual = index < 30 ? lowResidual(random) : moderateResidual(random);
    } else if (scenario === "transient-interruption") {
      residual = index >= 20 && index < 25 ? highResidual(random) : lowResidual(random);
    } else if (scenario === "return-to-baseline") {
      residual = index >= 20 && index < 40 ? moderateResidual(random) : lowResidual(random);
    } else {
      residual = lowResidual(random);
    }
    observations.push({ index, context: "region-a", residual });
  }
  return observations;
}

function createDetector(kind) {
  if (kind === "legacy") {
    return new BidirectionalPageHinkleyResidualDetector(manifest.detectorConfig.legacy);
  }
  return new ConfirmedResidualShiftDetector(manifest.detectorConfig.confirmed);
}

function runRouted(kind, observations, scenario) {
  const detectors = new Map();
  const signals = [];
  let resetCount = 0;
  for (const observation of observations) {
    if (scenario === "transient-interruption" && observation.index === 25) {
      for (const detector of detectors.values()) detector.reset();
      resetCount += 1;
    }
    if (!detectors.has(observation.context)) detectors.set(observation.context, createDetector(kind));
    const result = detectors.get(observation.context).update(observation.residual);
    if (result.signal) {
      signals.push({
        index: observation.index,
        context: observation.context,
        direction: result.direction
      });
      if (kind === "legacy") detectors.get(observation.context).reset();
    }
  }
  return { signals, resetCount, contextCount: detectors.size };
}

function runSharedContextDiagnostic(kind, observations) {
  const detector = createDetector(kind);
  const signals = [];
  for (const observation of observations) {
    const result = detector.update(observation.residual);
    if (result.signal) {
      signals.push({ index: observation.index, direction: result.direction });
      if (kind === "legacy") detector.reset();
    }
  }
  return signals;
}

function firstDelay(signals, changePoint, direction) {
  const event = signals.find(item => item.index >= changePoint
    && (!direction || item.direction === direction));
  return event ? event.index - changePoint : null;
}

function summarizeScenario(scenario, episodes) {
  const legacy = episodes.map(item => item.legacy);
  const confirmed = episodes.map(item => item.confirmed);
  const countEpisodes = (results, predicate) => results.filter(predicate).length;
  const countSignals = results => results.reduce((sum, item) => sum + item.signals.length, 0);
  const avg = values => values.length
    ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2))
    : null;
  const summary = {
    scenario,
    episodes: episodes.length,
    legacy: {
      episodesWithSignal: countEpisodes(legacy, x => x.signals.length > 0),
      totalSignals: countSignals(legacy)
    },
    confirmed: {
      episodesWithSignal: countEpisodes(confirmed, x => x.signals.length > 0),
      totalSignals: countSignals(confirmed)
    }
  };
  if (scenario === "moderate-shift") {
    summary.changePoint = 30;
    summary.legacy.detectionEpisodes = countEpisodes(legacy, x => firstDelay(x.signals, 30, "residual-increase") !== null);
    summary.confirmed.detectionEpisodes = countEpisodes(confirmed, x => firstDelay(x.signals, 30, "residual-increase") !== null);
    summary.legacy.meanDetectionDelay = avg(legacy.map(x => firstDelay(x.signals, 30, "residual-increase")).filter(x => x !== null));
    summary.confirmed.meanDetectionDelay = avg(confirmed.map(x => firstDelay(x.signals, 30, "residual-increase")).filter(x => x !== null));
  } else if (scenario === "return-to-baseline") {
    summary.changePoints = [20, 40];
    for (const [name, results] of [["legacy", legacy], ["confirmed", confirmed]]) {
      summary[name].increaseDetectionEpisodes = countEpisodes(results, x => firstDelay(x.signals, 20, "residual-increase") !== null);
      summary[name].returnDetectionEpisodes = countEpisodes(results, x => firstDelay(x.signals, 40, "residual-decrease") !== null);
      summary[name].meanIncreaseDelay = avg(results.map(x => firstDelay(x.signals, 20, "residual-increase")).filter(x => x !== null));
      summary[name].meanReturnDelay = avg(results.map(x => firstDelay(x.signals, 40, "residual-decrease")).filter(x => x !== null));
    }
  } else if (scenario === "context-mismatch") {
    summary.contextRouting = {
      detectorInstancesPerEpisode: 2,
      routedFalseChallengeEpisodes: countEpisodes(confirmed, x => x.signals.length > 0),
      sharedStateDiagnosticEpisodes: countEpisodes(episodes.map(x => ({ signals: x.sharedDiagnostic })), x => x.signals.length > 0),
      sharedStateDiagnosticTotalSignals: episodes.reduce((sum, x) => sum + x.sharedDiagnostic.length, 0),
      interpretation: "The detector has no context identity of its own; context isolation is provided by the caller's per-context detector routing."
    };
  }
  return summary;
}

const scenarios = manifest.data.scenarios;
const episodesByScenario = Object.fromEntries(scenarios.map(scenario => [scenario, []]));
const inputDigest = crypto.createHash("sha256");
for (let seed = seedStart; seed <= seedEnd; seed += 1) {
  for (const scenario of scenarios) {
    const observations = makeEpisode(scenario, seed);
    inputDigest.update(JSON.stringify({ scenario, seed, observations }));
    const legacy = runRouted("legacy", observations, scenario);
    const confirmed = runRouted("confirmed", observations, scenario);
    const sharedDiagnostic = scenario === "context-mismatch"
      ? runSharedContextDiagnostic("confirmed", observations) : [];
    episodesByScenario[scenario].push({
      seed,
      legacy,
      confirmed,
      sharedDiagnostic
    });
  }
}

const summaries = scenarios.map(scenario => summarizeScenario(scenario, episodesByScenario[scenario]));
const byName = Object.fromEntries(summaries.map(item => [item.scenario, item]));
const gates = {
  stationaryFalseChallenge: {
    actual: byName["stationary-noise"].confirmed.episodesWithSignal,
    maximum: manifest.gates.stationaryFalseChallengeEpisodesAtMost
  },
  transientFalseChallenge: {
    actual: byName["transient-interruption"].confirmed.episodesWithSignal,
    maximum: manifest.gates.transientFalseChallengeEpisodesAtMost
  },
  contextMismatchFalseChallenge: {
    actual: byName["context-mismatch"].contextRouting.routedFalseChallengeEpisodes,
    maximum: manifest.gates.contextMismatchFalseChallengeEpisodesAtMost
  },
  moderateShiftDetection: {
    actual: byName["moderate-shift"].confirmed.detectionEpisodes,
    minimum: manifest.gates.moderateShiftDetectionEpisodesAtLeast
  },
  returnToBaselineIncreaseDetection: {
    actual: byName["return-to-baseline"].confirmed.increaseDetectionEpisodes,
    minimum: manifest.gates.returnToBaselineIncreaseDetectionEpisodesAtLeast
  },
  returnToBaselineDecreaseDetection: {
    actual: byName["return-to-baseline"].confirmed.returnDetectionEpisodes,
    minimum: manifest.gates.returnToBaselineDecreaseDetectionEpisodesAtLeast
  }
};
const gateResults = Object.fromEntries(Object.entries(gates).map(([name, gate]) => [
  name,
  Object.hasOwn(gate, "maximum") ? gate.actual <= gate.maximum : gate.actual >= gate.minimum
]));
const report = {
  schemaVersion: 1,
  experiment: manifest.experiment,
  status: "development-diagnostic-complete",
  overallPass: Object.values(gateResults).every(Boolean),
  scope: {
    seedRange: [seedStart, seedEnd],
    seeds: seedEnd - seedStart + 1,
    scenarios,
    episodesPerScenario: manifest.data.episodesPerScenario,
    pairedEpisodes: manifest.data.totalPairedEpisodes,
    detectorEpisodeRuns: manifest.data.totalDetectorEpisodeRuns,
    heldOutAcceptanceAccessed: false,
    learningPoliciesExecuted: false,
    knowledgeRevisionsPossible: false,
    tuningDuringRun: false
  },
  provenance: {
    workflowRunId: process.env.GITHUB_RUN_ID ?? null,
    runAttempt: Number(process.env.GITHUB_RUN_ATTEMPT ?? 1),
    sourceCommit: process.env.GITHUB_SHA ?? null,
    manifestPath: "e005/bench/e005.3.4-detector-only-manifest.json",
    inputSha256: inputDigest.digest("hex")
  },
  detectorConfiguration: manifest.detectorConfig,
  summaries,
  gates: Object.fromEntries(Object.entries(gates).map(([name, gate]) => [
    name,
    { ...gate, passed: gateResults[name] }
  ])),
  episodeEvidence: Object.fromEntries(scenarios.map(scenario => [
    scenario,
    episodesByScenario[scenario]
  ]))
};

if (Object.values(episodesByScenario).some(items => items.length !== manifest.data.episodesPerScenario)) {
  throw new Error("Episode completeness failure");
}
const expectedEpisodes = (seedEnd - seedStart + 1) * scenarios.length;
if (report.scope.pairedEpisodes !== expectedEpisodes
  || report.scope.detectorEpisodeRuns !== expectedEpisodes * 2) {
  throw new Error("Paired episode count does not match the frozen manifest");
}
const outputDir = path.join(here, "output");
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, "e005.3.4-detector-only-report.json");
fs.writeFileSync(outputPath, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({
  status: report.status,
  overallPass: report.overallPass,
  seedRange: report.scope.seedRange,
  pairedEpisodes: report.scope.pairedEpisodes,
  detectorEpisodeRuns: report.scope.detectorEpisodeRuns,
  summaries: report.summaries,
  gates: report.gates,
  outputPath
}, null, 2));
