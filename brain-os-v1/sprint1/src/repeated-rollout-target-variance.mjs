import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const variance = values => {
  if (!values.length) return 0;
  const center = mean(values);
  return values.reduce((sum, value) => sum + (value - center) ** 2, 0) / values.length;
};
const squaredDistance = (a, b) => a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0);

function validateOptions({ pairs, repeats, horizon, gamma }) {
  if (!Array.isArray(pairs) || pairs.length === 0) throw new Error("at least one repeated-rollout pair is required");
  if (!Number.isInteger(repeats) || repeats < 2) throw new Error("repeats must be an integer >= 2");
  if (!Number.isInteger(horizon) || horizon < 1) throw new Error("horizon must be a positive integer");
  if (!(gamma >= 0 && gamma <= 1)) throw new Error("gamma must be between 0 and 1");
  for (const pair of pairs) {
    if (!Number.isInteger(pair.seed)) throw new Error("each pair requires an integer initial-state seed");
    if (!ACTIONS.includes(pair.action)) throw new Error("each pair requires a valid first action");
  }
}

/**
 * Estimates continuation-induced target variance while holding the initial
 * hidden state (via its environment seed) and first action fixed. The learner
 * sees observations only; no hidden state or transition internals are exposed.
 */
export function runRepeatedRolloutTargetVarianceDiagnostic(agent, {
  pairs = Array.from({ length: 24 }, (_, index) => ({
    seed: 14000 + index,
    action: ACTIONS[index % ACTIONS.length]
  })),
  repeats = 20,
  horizon = 6,
  gamma = 0.85,
  continuationSeedBase = 240000,
  goalState = [0, 0],
  dynamicsVariant = "base",
  sensorVariant = "base"
} = {}) {
  validateOptions({ pairs, repeats, horizon, gamma });
  if (!Number.isInteger(continuationSeedBase)) throw new Error("continuationSeedBase must be an integer");

  const goal = agent.encode(observeWorld(goalState, sensorVariant));
  const perSeed = pairs.map((pair, pairIndex) => {
    const rollouts = [];
    for (let repeat = 0; repeat < repeats; repeat += 1) {
      const continuationSeed = continuationSeedBase + pairIndex * 1009 + repeat;
      const env = createEpisode(pair.seed, { dynamicsVariant, sensorVariant });
      const rng = createRandom(continuationSeed);
      let observation = env.observe();
      let discountedReturn = 0;
      let discount = 1;

      for (let step = 0; step < horizon; step += 1) {
        const action = step === 0
          ? pair.action
          : ACTIONS[Math.floor(rng() * ACTIONS.length)];
        const before = Math.sqrt(squaredDistance(agent.encode(observation), goal));
        observation = env.step(action);
        const after = Math.sqrt(squaredDistance(agent.encode(observation), goal));
        discountedReturn += discount * (before - after);
        discount *= gamma;
      }

      rollouts.push({ repeat, continuationSeed, discountedReturn });
    }

    const returns = rollouts.map(row => row.discountedReturn);
    return {
      seed: pair.seed,
      firstAction: pair.action,
      repeats,
      meanReturn: mean(returns),
      continuationVariance: variance(returns),
      continuationStandardDeviation: Math.sqrt(variance(returns)),
      returns: rollouts
    };
  });

  const pairMeans = perSeed.map(row => row.meanReturn);
  const withinPairVariance = mean(perSeed.map(row => row.continuationVariance));
  const betweenPairVariance = variance(pairMeans);
  const allReturns = perSeed.flatMap(row => row.returns.map(rollout => rollout.discountedReturn));

  return {
    experiment: "SPRINT-1.1.5-A repeated-rollout target-variance diagnostic",
    protocol: {
      initialStateHeldFixedWithinPair: true,
      firstActionHeldFixedWithinPair: true,
      continuationPolicy: "uniform random over the existing discrete action set",
      continuationSeedsIndependentByRepeat: true,
      horizon,
      gamma,
      repeatsPerPair: repeats,
      pairCount: pairs.length,
      totalRollouts: pairs.length * repeats,
      dynamicsVariant,
      sensorVariant,
      varianceConvention: "population variance (ddof=0)",
      decomposition: "mean within-pair continuation variance and between-pair variance of pair means; descriptive, not asserted to be an exact causal decomposition"
    },
    summary: {
      meanPairReturn: mean(pairMeans),
      meanWithinPairContinuationVariance: withinPairVariance,
      betweenPairMeanVariance: betweenPairVariance,
      pooledReturnVariance: variance(allReturns),
      pairsWithNonZeroContinuationVariance: perSeed.filter(row => row.continuationVariance > 1e-12).length
    },
    perSeed
  };
}
