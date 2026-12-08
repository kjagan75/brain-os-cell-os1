import { readFile } from "node:fs/promises";
import { createBaseline, BASELINE_IDS } from "./baselines.mjs";
import { generateEpisode, SCENARIO_IDS } from "./scenarios.mjs";
import { scoreEpisode } from "./metrics.mjs";

const manifest = JSON.parse(await readFile(new URL("./manifest.json", import.meta.url), "utf8"));
const seeds = manifest.heldOutTestSeeds;
const started = performance.now();
const results = [];

for (const scenario of SCENARIO_IDS) {
  for (const seed of Array.from({ length: seeds[1] - seeds[0] + 1 }, (_, i) => seeds[0] + i)) {
    const { publicEpisode, evaluation } = generateEpisode({ scenario, seed, steps: manifest.stepsPerEpisode });
    for (const policyName of BASELINE_IDS) {
      const policy = createBaseline(policyName, publicEpisode, { window: manifest.scoring.majorityWindow });
      const predictions = [];
      for (const observation of publicEpisode.observations) {
        predictions.push(policy.predict(observation.context));
        policy.observe(observation);
      }
      results.push({
        scenario, seed, policy: policyName,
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

const grouped = {};
for (const row of results) {
  const key = `${row.scenario}/${row.policy}`;
  grouped[key] ??= { episodes: 0, accuracy: 0, brierScore: 0, expectedBrierScore: 0, revisionCount: 0, falseRevisionCount: 0 };
  const target = grouped[key];
  target.episodes += 1;
  for (const metric of ["accuracy", "brierScore", "expectedBrierScore", "revisionCount", "falseRevisionCount"]) {
    target[metric] += row.metrics[metric];
  }
}
for (const value of Object.values(grouped)) {
  for (const metric of ["accuracy", "brierScore", "expectedBrierScore", "revisionCount", "falseRevisionCount"]) {
    value[metric] /= value.episodes;
  }
}

const report = {
  experiment: "E005.1 deterministic knowledge-improvement benchmark",
  manifest,
  source: { node: process.version },
  candidate: { id: "brain-os-e005-shared-core", status: "pending-s3-adapter", results: null },
  baselineSummary: grouped,
  episodeCount: results.length,
  rawResults: results,
  runtimeMs: performance.now() - started
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
