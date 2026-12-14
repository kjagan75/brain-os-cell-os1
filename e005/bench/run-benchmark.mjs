import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createBaseline, BASELINE_IDS } from "./baselines.mjs";
import { generateEpisode, SCENARIO_IDS } from "./scenarios.mjs";
import { scoreEpisode } from "./metrics.mjs";

const manifestText = await readFile(new URL("./manifest.json", import.meta.url), "utf8");
const manifest = JSON.parse(manifestText);
const manifestSha256 = createHash("sha256").update(manifestText).digest("hex");
const seeds = manifest.heldOutTestSeeds;
const results = [];

for (const scenario of SCENARIO_IDS) {
  for (let seed = seeds[0]; seed <= seeds[1]; seed += 1) {
    const { publicEpisode, evaluation } = generateEpisode({ scenario, seed, steps: manifest.stepsPerEpisode });
    for (const policyName of BASELINE_IDS) {
      const policy = createBaseline(policyName, publicEpisode, { window: manifest.scoring.majorityWindow, priorWeight: manifest.scoring.majorityPriorWeight });
      const predictions = [];
      for (const observation of publicEpisode.observations) {
        predictions.push(policy.predict(observation.context));
        policy.observe(observation);
      }
      results.push({
        scenario, seed, policy: policyName,
        metrics: scoreEpisode({ predictions, observations: publicEpisode.observations, evaluation, revisions: policy.revisions })
      });
    }
  }
}

const scalarMetrics = [
  "accuracy", "expectedAccuracy", "brierScore", "expectedBrierScore", "expectedDecisionUtility",
  "highConfidenceErrorRate", "regressionRate", "revisionCount", "falseRevisionCount",
  "falseRevisionRate", "correctionPrecision", "correctionRecall", "meanDetectionDelay",
  "independentLineageCount", "auditCompletenessRate"
];
const grouped = {};
for (const row of results) {
  const key = `${row.scenario}/${row.policy}`;
  grouped[key] ??= { episodes: 0, metrics: {} };
  const group = grouped[key];
  group.episodes += 1;
  for (const metric of scalarMetrics) {
    const value = row.metrics[metric];
    if (value === null || value === undefined) continue;
    group.metrics[metric] ??= [];
    group.metrics[metric].push(value);
  }
}

// Episode-level 95% normal-approximation intervals. These are descriptive
// intervals, not paired policy-comparison intervals or proof of acceptance.
for (const group of Object.values(grouped)) {
  for (const [metric, values] of Object.entries(group.metrics)) {
    const n = values.length;
    const mean = values.reduce((sum, value) => sum + value, 0) / n;
    const variance = n > 1 ? values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1) : 0;
    const standardDeviation = Math.sqrt(variance);
    const margin = n > 1 ? 1.96 * standardDeviation / Math.sqrt(n) : null;
    group.metrics[metric] = {
      mean,
      n,
      sampleStandardDeviation: standardDeviation,
      ci95NormalApproximation: margin === null ? null : { lower: mean - margin, upper: mean + margin }
    };
  }
}

const report = {
  experiment: "E005.1 deterministic knowledge-improvement benchmark",
  manifest,
  source: {
    node: process.version,
    commitSha: process.env.BRAIN_OS_SOURCE_COMMIT ?? process.env.GITHUB_SHA ?? "local-uncommitted",
    manifestSha256
  },
  candidate: {
    id: "brain-os-e005-shared-core",
    status: "pending-s3-adapter",
    results: null
  },
  statisticalNotes: {
    unitOfAnalysis: "one complete seeded episode",
    interval: "mean plus/minus 1.96 standard errors using episode-level sample standard deviation",
    limitation: "descriptive normal-approximation intervals; paired policy-difference intervals and pre-registered acceptance thresholds are required for E005 acceptance"
  },
  limitations: [
    "Synthetic deterministic scenarios do not establish real-world knowledge improvement.",
    "This report contains only the three baseline controls; the BRAIN-OS candidate is not implemented and has no performance result.",
    "Episode-level confidence intervals are descriptive normal approximations, not paired policy-difference intervals.",
    "Scenario distributions and source-quality patterns are bounded and predeclared; results do not demonstrate open-ended reasoning or AGI."
  ],
  nextDependency: "E005.2 revision persistence (Sprint S2) in the same shared SQLite knowledge store; the candidate remains pending until the later shared cognitive-loop adapter is implemented in S3.",
  baselineSummary: grouped,
  episodeCount: results.length,
  rawResults: results
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
