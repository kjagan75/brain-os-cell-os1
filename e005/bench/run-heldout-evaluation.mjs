import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { createBaseline, BASELINE_IDS } from "./baselines.mjs";
import { generateEpisode, SCENARIO_IDS } from "./scenarios.mjs";
import { scoreEpisode } from "./metrics.mjs";
import { SharedCoreCandidatePolicy } from "./shared-core-candidate.mjs";

const manifestText = await readFile(new URL("./heldout-acceptance-manifest.json", import.meta.url), "utf8");
const manifest = JSON.parse(manifestText);
const configText = await readFile(new URL("./candidate-development.json", import.meta.url), "utf8");
const config = JSON.parse(configText);
const manifestSha256 = createHash("sha256").update(manifestText).digest("hex");
const configSha256 = createHash("sha256").update(configText).digest("hex");
if (configSha256 !== manifest.candidate.configurationSha256) throw new Error("candidate configuration hash mismatch");
if (process.env.BRAIN_OS_SOURCE_COMMIT !== manifest.candidate.evaluationSourceCommit) throw new Error("evaluation source commit does not match frozen manifest");
const [firstSeed, lastSeed] = manifest.data.heldOutSeeds;
const heldOutSeeds = Array.from({ length: lastSeed - firstSeed + 1 }, (_, i) => firstSeed + i);
for (const seed of heldOutSeeds) {
  if (seed >= manifest.data.trainingSeeds[0] && seed <= manifest.data.trainingSeeds[1]) throw new Error("held-out seed overlaps training");
  if (seed >= manifest.data.validationSeeds[0] && seed <= manifest.data.validationSeeds[1]) throw new Error("held-out seed overlaps validation");
}
if (SCENARIO_IDS.length !== manifest.data.scenarios.length || manifest.data.scenarios.some(s => !SCENARIO_IDS.includes(s))) {
  throw new Error("scenario set does not match frozen manifest");
}
if (BASELINE_IDS.length !== manifest.data.baselines.length || manifest.data.baselines.some(s => !BASELINE_IDS.includes(s))) {
  throw new Error("baseline set does not match frozen manifest");
}

const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-heldout-"));
const filePath = join(directory, "shared.sqlite");
const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
const classificationStore = new KnowledgeClassification();
const rawResults = [];
const baselineOptions = { window: manifest.data.majorityWindow, priorWeight: manifest.data.majorityPriorWeight };

async function runPolicy(policy, observations) {
  const predictions = [];
  for (const observation of observations) {
    predictions.push(await policy.predict(observation.context));
    await policy.observe(observation);
  }
  return predictions;
}

try {
  for (const scenario of manifest.data.scenarios) {
    for (const seed of heldOutSeeds) {
      const { publicEpisode, evaluation } = generateEpisode({ scenario, seed, steps: manifest.data.stepsPerEpisode });
      for (const policyName of manifest.data.baselines) {
        const policy = createBaseline(policyName, publicEpisode, baselineOptions);
        const predictions = await runPolicy(policy, publicEpisode.observations);
        rawResults.push({
          scenario, seed, policy: policyName,
          metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation, revisions: policy.revisions })
        });
      }
      const candidate = new SharedCoreCandidatePolicy({
        episode: publicEpisode, classificationStore, knowledgeStore, revisionRepository,
        namespace: "heldout-" + scenario + "-" + seed,
        learningParameters: config.learningParameters
      });
      const predictions = await runPolicy(candidate, publicEpisode.observations);
      const trace = candidate.getTrace();
      const observationEvents = trace.filter(item => item.type === "observation");
      const requiredAuditFields = ["predictionId", "sourceId", "lineageId", "evidenceRef", "quality", "integrity", "observedAt"];
      const completeAuditEvents = observationEvents.filter(item => requiredAuditFields.every(field => item[field] !== undefined && item[field] !== null)).length;
      rawResults.push({
        scenario, seed, policy: "brain-os-e005",
        metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation, revisions: candidate.revisions }),
        trace: {
          predictionCount: trace.filter(item => item.type === "prediction").length,
          observationCount: observationEvents.length,
          completeAuditEvents,
          revisionCount: candidate.revisions.length,
          revisions: candidate.revisions.map(item => ({ index: item.index, context: item.context, before: item.before, after: item.after }))
        }
      });
    }
  }
} finally {
  await revisionRepository.close();
  await knowledgeStore.close();
  await rm(directory, { recursive: true, force: true });
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
function interval(values) {
  if (!values.length) throw new Error("cannot calculate interval for empty paired sample");
  const average = mean(values);
  const variance = values.length > 1 ? values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1) : 0;
  const margin = values.length > 1 ? 1.96 * Math.sqrt(variance) / Math.sqrt(values.length) : 0;
  return { n: values.length, mean: average, ci95: { lower: average - margin, upper: average + margin } };
}
const index = new Map(rawResults.map(row => [[row.scenario, row.seed, row.policy].join("/"), row]));
function rows(scenarios, policy) {
  return rawResults.filter(row => scenarios.includes(row.scenario) && row.policy === policy);
}
function paired(scenarios, baseline, metric) {
  const differences = [];
  for (const scenario of scenarios) for (const seed of heldOutSeeds) {
    differences.push(index.get([scenario, seed, "brain-os-e005"].join("/")).metrics[metric]
      - index.get([scenario, seed, baseline].join("/")).metrics[metric]);
  }
  return interval(differences);
}
const combined = ["reliable-contradiction", "distribution-shift"];
const pairedComparisons = {};
for (const baseline of ["no-update", "naive-overwrite", "majority-recency"]) {
  pairedComparisons["combined/" + baseline] = {
    expectedBrierScore: paired(combined, baseline, "expectedBrierScore"),
    expectedDecisionUtility: paired(combined, baseline, "expectedDecisionUtility")
  };
}
for (const scenario of ["stationary-noise", "transient-noise"]) {
  pairedComparisons[scenario + "/naive-overwrite/falseRevisionRate"] = paired([scenario], "naive-overwrite", "falseRevisionRate");
}
const perScenario = {};
for (const scenario of manifest.data.scenarios) {
  perScenario[scenario] = {};
  for (const policy of ["brain-os-e005", ...manifest.data.baselines]) {
    const group = rows([scenario], policy);
    const metricNames = ["expectedBrierScore", "expectedDecisionUtility", "falseRevisionRate", "regressionRate", "revisionCount", "meanDetectionDelay", "highConfidenceErrorRate", "auditCompletenessRate"];
    perScenario[scenario][policy] = {
      episodes: group.length,
      metrics: Object.fromEntries(metricNames.map(name => [name, interval(group.map(row => row.metrics[name] ?? 0))])),
      candidateTrace: policy === "brain-os-e005" ? {
        observationEvents: group.reduce((sum, row) => sum + row.trace.observationCount, 0),
        completeAuditEvents: group.reduce((sum, row) => sum + row.trace.completeAuditEvents, 0),
        committedRevisions: group.reduce((sum, row) => sum + row.trace.revisionCount, 0)
      } : undefined
    };
  }
}
const candidateRows = rawResults.filter(row => row.policy === "brain-os-e005");
const candidateRevisions = candidateRows.flatMap(row => row.trace.revisions);
const allCandidateRevisionCount = candidateRows.reduce((sum, row) => sum + row.trace.revisionCount, 0);
const allCandidateRegressionCount = candidateRows.reduce((sum, row) => sum + row.metrics.regressionCount, 0);
const allObservationEvents = candidateRows.reduce((sum, row) => sum + row.trace.observationCount, 0);
const allCompleteAuditEvents = candidateRows.reduce((sum, row) => sum + row.trace.completeAuditEvents, 0);
const rate = scenario => mean(rows([scenario], "brain-os-e005").map(row => row.metrics.falseRevisionRate));
const misleadingRevisionCount = rows(["misleading-dependent-evidence"], "brain-os-e005").reduce((sum, row) => sum + row.trace.revisionCount, 0);
const contextFalseRevisionRate = rate("context-definition-mismatch");
const gates = {
  combinedConditions: {},
  falseRevisions: {},
  misleadingEvidence: { committedRevisionCount: misleadingRevisionCount, pass: misleadingRevisionCount === 0 },
  contextMismatch: { candidateFalseRevisionRate: contextFalseRevisionRate, maximum: 0.05, pass: contextFalseRevisionRate <= 0.05 },
  regressionRate: { count: allCandidateRegressionCount, denominator: allCandidateRevisionCount, rate: allCandidateRevisionCount === 0 ? 0 : allCandidateRegressionCount / allCandidateRevisionCount, maximum: 0.05 },
  auditCompleteness: { observationEvents: allObservationEvents, completeAuditEvents: allCompleteAuditEvents, rate: allObservationEvents === 0 ? 0 : allCompleteAuditEvents / allObservationEvents, pass: allObservationEvents === 6 * 20 * 60 && allCompleteAuditEvents === allObservationEvents }
};
for (const baseline of ["no-update", "naive-overwrite"]) {
  const result = pairedComparisons["combined/" + baseline];
  gates.combinedConditions[baseline] = {
    expectedBrierScore: { ...result.expectedBrierScore, requiredMeanAtMost: -0.005, pass: result.expectedBrierScore.mean <= -0.005 && result.expectedBrierScore.ci95.upper < 0 },
    expectedDecisionUtility: { ...result.expectedDecisionUtility, requiredMeanAtLeast: 0.02, pass: result.expectedDecisionUtility.mean >= 0.02 && result.expectedDecisionUtility.ci95.lower > 0 }
  };
  gates.combinedConditions[baseline].pass = gates.combinedConditions[baseline].expectedBrierScore.pass && gates.combinedConditions[baseline].expectedDecisionUtility.pass;
}
for (const scenario of ["stationary-noise", "transient-noise"]) {
  const candidateRate = rate(scenario);
  const diff = pairedComparisons[scenario + "/naive-overwrite/falseRevisionRate"];
  gates.falseRevisions[scenario] = {
    candidateRate, maximum: 0.05, candidateMinusNaive: diff,
    pass: candidateRate <= 0.05 && diff.mean <= -0.05 && diff.ci95.upper < 0
  };
}
gates.regressionRate.pass = (allCandidateRevisionCount === 0 ? 0 : allCandidateRegressionCount / allCandidateRevisionCount) <= 0.05;
gates.overallPass = Object.values(gates.combinedConditions).every(item => item.pass)
  && Object.values(gates.falseRevisions).every(item => item.pass)
  && gates.misleadingEvidence.pass && gates.contextMismatch.pass
  && gates.regressionRate.pass && gates.auditCompleteness.pass;

const report = {
  experiment: "E005.4 independent held-out evaluation",
  status: "completed-once",
  evaluationSourceCommit: process.env.BRAIN_OS_SOURCE_COMMIT,
  frozenCandidateCodeCommit: manifest.candidate.codeCommit,
  manifestSha256,
  configurationSha256: configSha256,
  heldOutSeeds,
  scenarioCount: manifest.data.scenarios.length,
  episodesPerScenario: heldOutSeeds.length,
  policies: ["brain-os-e005", ...manifest.data.baselines],
  totalEpisodePolicyRuns: rawResults.length,
  statisticalProtocol: manifest.statistics,
  acceptanceCriteria: manifest.acceptanceCriteria,
  pairedComparisons,
  perScenario,
  candidateRevisionContextCounts: Object.fromEntries(["region-a", "region-b"].map(context => [context, candidateRevisions.filter(item => item.context === context).length])),
  gates,
  rawResults
};
await writeFile("e005/bench/heldout-report.json", JSON.stringify(report, null, 2) + "\n");
process.stdout.write(JSON.stringify({
  experiment: report.experiment,
  status: report.status,
  heldOutSeeds,
  scenarioCount: report.scenarioCount,
  totalEpisodePolicyRuns: report.totalEpisodePolicyRuns,
  gates: report.gates,
  reportPath: "e005/bench/heldout-report.json"
}, null, 2) + "\n");
if (!gates.overallPass) process.exitCode = 1;
