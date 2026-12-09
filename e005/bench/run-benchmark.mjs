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
        scenario,
        seed,
        policy: policyName,
        metrics: scoreEpisode({
          predictions,
          observations: publicEpisode.observations,
          evaluation,
          revisions: policy.revisions
        })
      });
    }
  }
}

const scalarMetrics = [
  "accuracy",
  "expectedAccuracy",
  "brierScore",
  "expectedBrierScore",
  "expectedDecisionUtility",
  "highConfidenceErrorRate",
  "regressionRate",
  "revisionCount",
  "falseRevisionCount",
  "falseRevisionRate",
  "correctionPrecision",
  "correctionRecall",
  "meanDetectionDelay",
  "independentLineageCount",
  "auditCompletenessRate"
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
    group.metrics[metric] ??= { total: 0, count: 0 };
    group.metrics[metric].total += value;
    group.metrics[metric].count += 1;
  }
}
for (const group of Object.values(grouped)) {
  for (const [metric, aggregate] of Object.entries(group.metrics)) {
    group.metrics[metric] = aggregate.total / aggregate.count;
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
  baselineSummary: grouped,
  episodeCount: results.length,
  rawResults: results
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
