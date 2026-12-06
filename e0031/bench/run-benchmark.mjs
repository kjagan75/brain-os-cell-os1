import { runDiscoveryEpisode } from "../src/discovery.mjs";

const SEEDS = Array.from({ length: 50 }, (_, index) => 18029 + index);
const CONFIG = Object.freeze({ trainingSteps: 120, holdoutSamples: 20, noiseStd: 0.08, exploration: 0.16 });

const results = SEEDS.map((seed) => runDiscoveryEpisode({ ...CONFIG, seed }));
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const deltas = results.map((result) => result.evaluation.learnedHoldoutMse - result.evaluation.priorHoldoutMse);
const meanDelta = mean(deltas);
const variance = mean(deltas.map((value) => (value - meanDelta) ** 2));
const standardError = Math.sqrt(variance / deltas.length);
const ci95 = { lower: meanDelta - 1.96 * standardError, upper: meanDelta + 1.96 * standardError };
const priorMse = mean(results.map((result) => result.evaluation.priorHoldoutMse));
const learnedMse = mean(results.map((result) => result.evaluation.learnedHoldoutMse));
const report = {
  experiment: "E003.1 independent knowledge discovery",
  preregistration: {
    seeds: SEEDS,
    ...CONFIG,
    nonLearningPredictionBaseline: "constant prior mean 0.5",
    randomChoiceControl: "uniformly selected action",
    scriptedLookupControl: "always choose action 0; hidden reward mapping is independently shuffled per seed",
    primaryMetric: "held-out prediction mean squared error",
    acceptance: "at least 10% lower mean held-out MSE than prior baseline and paired 95% normal-approximation CI for learned-minus-prior MSE entirely below zero"
  },
  summary: {
    episodes: results.length,
    meanPriorHoldoutMse: priorMse,
    meanLearnedHoldoutMse: learnedMse,
    relativeMseImprovement: (priorMse - learnedMse) / priorMse,
    pairedMseDifference: meanDelta,
    pairedMseDifferenceCi95: ci95,
    learnedBestActionAccuracy: mean(results.map((x) => Number(x.evaluation.learnedBestActionCorrect))),
    randomChoiceAccuracy: mean(results.map((x) => Number(x.evaluation.randomChoiceCorrect))),
    scriptedLookupAccuracy: mean(results.map((x) => Number(x.evaluation.scriptedLookupCorrect)))
  },
  perSeed: results.map(({ seed, evaluation }) => ({ seed, ...evaluation }))
};
const accepted =
  report.summary.relativeMseImprovement >= 0.10 &&
  ci95.upper < 0;
report.acceptance = {
  passed: accepted,
  rule: ">=10% relative held-out MSE improvement and paired 95% CI upper bound < 0",
  note: "The interval is a normal approximation over 50 paired seed-level differences; this is a synthetic task, not evidence of general intelligence."
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
if (!accepted) process.exitCode = 1;
