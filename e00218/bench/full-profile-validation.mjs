// Full-profile validation: paired 50-seed comparison against pinned E002.18.5.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runBenchmark as optimisedRun } from "../src/e00218.mjs";

const baselinePath = process.env.BRAIN_OS_BASELINE_MODULE;
if (!baselinePath) throw new Error("BRAIN_OS_BASELINE_MODULE is required");
const { runBenchmark: baselineRun } = await import(pathToFileURL(path.resolve(baselinePath)).href);
const config = JSON.parse(fs.readFileSync(new URL("../config/default.json", import.meta.url), "utf8"));
const seeds = Array.from({ length: 50 }, (_, i) => 18029 + i);
const environments = ["stationary", "context_shift", "high_noise"];
const options = { ...config, seeds, environments };
console.log("Running pinned E002.18.5 baseline: 50 seeds x 9 policies x 3 environments");
const baseline = baselineRun(options);
console.log("Running E002.18.6 optimised implementation with identical workload");
const optimised = optimisedRun(options);
const baselineJson = JSON.stringify(baseline);
const optimisedJson = JSON.stringify(optimised);
if (baselineJson !== optimisedJson) {
  fs.writeFileSync("evidence/e002218/baseline.json", JSON.stringify(baseline, null, 2) + "\n");
  fs.writeFileSync("evidence/e002218/optimised.json", JSON.stringify(optimised, null, 2) + "\n");
  throw new Error("Full-profile scientific output differs from pinned E002.18.5 baseline");
}
const summary = {
  experiment: "E002.18 final full-profile validation",
  baselineCommit: "158e02f11a882d4d53afb7f0874c5144184a0900",
  workload: { population: config.population, epochs: config.epochs, decisionsPerRun: config.population * config.epochs,
    seeds: seeds.length, seedStart: seeds[0], seedEnd: seeds.at(-1), policies: 9, environments },
  pairedRuns: seeds.length * 9 * environments.length,
  totalDecisionsPerImplementation: seeds.length * 9 * environments.length * config.population * config.epochs,
  result: "exact scientific output equivalence",
  baselineAndOptimisedIdentical: true
};
fs.writeFileSync("evidence/e002218/validation-summary.json", JSON.stringify(summary, null, 2) + "\n");
fs.writeFileSync("evidence/e002218/benchmark-summary.json", JSON.stringify({
  experiment: baseline.experiment, seeds: baseline.seeds,
  results: baseline.results.map(environment => ({
    environment: environment.environment,
    policies: environment.policies.map(policy => ({
      policy: policy.policy, runs: policy.runs, meanReward: policy.meanReward,
      meanRegret: policy.meanRegret, acquisitionRate: policy.acquisitionRate,
      pairedDeltaVsUcb: policy.pairedDeltaVsUcb,
      pairedDeltaVsRiskAware: policy.pairedDeltaVsRiskAware
    }))
  }))
}, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));