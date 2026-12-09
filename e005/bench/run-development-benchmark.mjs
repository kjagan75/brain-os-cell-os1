import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { createBaseline, BASELINE_IDS } from "./baselines.mjs";
import { generateEpisode, SCENARIO_IDS } from "./scenarios.mjs";
import { scoreEpisode } from "./metrics.mjs";
import { SharedCoreCandidatePolicy } from "./shared-core-candidate.mjs";

const manifestText = await readFile(new URL("./manifest.json", import.meta.url), "utf8");
const manifest = JSON.parse(manifestText);
const candidateConfigText = await readFile(new URL("./candidate-development.json", import.meta.url), "utf8");
const candidateConfig = JSON.parse(candidateConfigText);
const candidateConfigSha256 = createHash("sha256").update(candidateConfigText).digest("hex");
const manifestSha256 = createHash("sha256").update(manifestText).digest("hex");
const splits = [
  { name: "training", seeds: manifest.trainingSeeds },
  { name: "validation", seeds: manifest.validationSeeds }
];
const heldOut = new Set(Array.from(
  { length: manifest.heldOutTestSeeds[1] - manifest.heldOutTestSeeds[0] + 1 },
  (_, index) => manifest.heldOutTestSeeds[0] + index
));
for (const split of splits) {
  for (let seed = split.seeds[0]; seed <= split.seeds[1]; seed += 1) {
    if (heldOut.has(seed)) throw new Error("development seed overlaps held-out test manifest");
  }
}

const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-development-"));
const filePath = join(directory, "shared.sqlite");
const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
const classificationStore = new KnowledgeClassification();
const results = [];

async function runPolicy(policy, observations) {
  const predictions = [];
  for (const observation of observations) {
    predictions.push(await policy.predict(observation.context));
    await policy.observe(observation);
  }
  return predictions;
}

try {
  for (const split of splits) {
    for (const scenario of SCENARIO_IDS) {
      for (let seed = split.seeds[0]; seed <= split.seeds[1]; seed += 1) {
        const { publicEpisode, evaluation } = generateEpisode({
          scenario, seed, steps: manifest.stepsPerEpisode
        });
        for (const policyName of BASELINE_IDS) {
          const policy = createBaseline(policyName, publicEpisode, {
            window: manifest.scoring.majorityWindow,
            priorWeight: manifest.scoring.majorityPriorWeight
          });
          const predictions = await runPolicy(policy, publicEpisode.observations);
          results.push({
            split: split.name, scenario, seed, policy: policyName,
            metrics: scoreEpisode({
              predictions, observations: publicEpisode.observations,
              evaluation, revisions: policy.revisions
            })
          });
        }

        const candidate = new SharedCoreCandidatePolicy({
          episode: publicEpisode,
          classificationStore,
          knowledgeStore,
          revisionRepository,
          namespace: split.name + "-" + scenario + "-" + seed,
          learningParameters: candidateConfig.learningParameters
        });
        const candidatePredictions = await runPolicy(candidate, publicEpisode.observations);
        results.push({
          split: split.name, scenario, seed, policy: "brain-os-e005",
          metrics: scoreEpisode({
            predictions: candidatePredictions,
            observations: publicEpisode.observations,
            evaluation,
            revisions: candidate.revisions
          }),
          trace: {
            predictionCount: candidate.getTrace().filter(item => item.type === "prediction").length,
            observationCount: candidate.getTrace().filter(item => item.type === "observation").length,
            revisionCount: candidate.revisions.length
          }
        });
      }
    }
  }
} finally {
  await revisionRepository.close();
  await knowledgeStore.close();
  await rm(directory, { recursive: true, force: true });
}

const scalarMetrics = [
  "expectedBrierScore", "expectedDecisionUtility", "falseRevisionRate",
  "regressionRate", "revisionCount", "meanDetectionDelay", "auditCompletenessRate"
];
function interval(values) {
  const n = values.length;
  if (!n) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const variance = n > 1
    ? values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1)
    : 0;
  const standardDeviation = Math.sqrt(variance);
  const margin = n > 1 ? 1.96 * standardDeviation / Math.sqrt(n) : null;
  return {
    mean, n, sampleStandardDeviation: standardDeviation,
    ci95NormalApproximation: margin === null ? null : { lower: mean - margin, upper: mean + margin }
  };
}

const grouped = {};
for (const row of results) {
  const key = [row.split, row.scenario, row.policy].join("/");
  grouped[key] ??= { episodes: 0, metrics: {} };
  grouped[key].episodes += 1;
  for (const metric of scalarMetrics) {
    const value = row.metrics[metric];
    if (value === null || value === undefined) continue;
    grouped[key].metrics[metric] ??= [];
    grouped[key].metrics[metric].push(value);
  }
}
for (const group of Object.values(grouped)) {
  for (const [metric, values] of Object.entries(group.metrics)) {
    group.metrics[metric] = interval(values);
  }
}

const byEpisode = new Map(results.map(row => [
  [row.split, row.scenario, row.seed, row.policy].join("/"), row
]));
const pairedDifferences = {};
for (const split of splits) {
  for (const scenario of SCENARIO_IDS) {
    for (const baseline of BASELINE_IDS) {
      const differences = { expectedBrierScore: [], expectedDecisionUtility: [] };
      for (let seed = split.seeds[0]; seed <= split.seeds[1]; seed += 1) {
        const candidate = byEpisode.get([split.name, scenario, seed, "brain-os-e005"].join("/"));
        const control = byEpisode.get([split.name, scenario, seed, baseline].join("/"));
        differences.expectedBrierScore.push(candidate.metrics.expectedBrierScore - control.metrics.expectedBrierScore);
        differences.expectedDecisionUtility.push(candidate.metrics.expectedDecisionUtility - control.metrics.expectedDecisionUtility);
      }
      pairedDifferences[[split.name, scenario, "brain-os-e005-vs-" + baseline].join("/")] = {
        convention: "candidate minus baseline; negative Brier and positive utility favour BRAIN-OS",
        expectedBrierScore: interval(differences.expectedBrierScore),
        expectedDecisionUtility: interval(differences.expectedDecisionUtility)
      };
    }
  }
}

const report = {
  experiment: "E005.3 shared-core development benchmark",
  status: "development-only-not-acceptance",
  source: {
    node: process.version,
    commitSha: process.env.BRAIN_OS_SOURCE_COMMIT ?? process.env.GITHUB_SHA ?? "local-uncommitted",
    manifestSha256,
    candidateConfigSha256
  },
  dataSplit: {
    trainingSeeds: manifest.trainingSeeds,
    validationSeeds: manifest.validationSeeds,
    heldOutTestSeeds: "not read or executed by this runner",
    leakageControls: manifest.leakageControls
  },
  candidate: {
    id: "brain-os-e005-shared-core",
    implementation: "SharedKnowledgeLearningCycle + E004.2B classification + E004.1P SQLite + E005.2 revision repository",
    separateKnowledgeStore: false,
    learningParameters: candidateConfig.learningParameters,
    evaluatorTruthPassedToCandidate: false,
    scenarioLabelsPassedToCandidate: false
  },
  statisticalNotes: {
    unitOfAnalysis: "one complete seeded episode",
    intervals: "episode-level descriptive normal-approximation 95% intervals",
    pairedDifferences: "paired episode differences; descriptive normal-approximation 95% intervals",
    acceptance: "training and validation are for development only; no E005.4 acceptance decision"
  },
  episodeCount: results.length,
  summary: grouped,
  pairedDifferences,
  rawResults: results
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
