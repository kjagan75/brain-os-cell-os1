import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";

const mean = xs => xs.reduce((s, v) => s + v,  0) / Math.max(1, xs.length);
const distance2 = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
const goalScore = (agent, z, goal, action, uncertaintyWeight = 0.015) => {
  const p = agent.model.predict(z, action);
  return distance2(p.mean, goal) + uncertaintyWeight * p.variance.reduce((s, v) => s + v, 0);
};

// Regret is measured with the base dynamics model, not memory's own corrected score.
// This makes the gate ask whether memory's proposed action is still defensible
// under the independently maintained model.
export function actionUtilityRegret(agent, observation, goalObservation, memoryChoice, modelChoice, { uncertaintyWeight = 0.015 } = {}) {
  const z = agent.encode(observation), goal = agent.encode(goalObservation);
  if (memoryChoice.action === modelChoice.action) return 0;
  const bestBaseScore = goalScore(agent, z, goal, modelChoice.action, uncertaintyWeight);
  const memoryActionBaseScore = goalScore(agent, z, goal, memoryChoice.action, uncertaintyWeight);
  return Math.max(0, memoryActionBaseScore - bestBaseScore);
}

export function evaluateActionGate(agent, { seeds, threshold, steps = 35, goalState = [0, 0], dynamicsVariant = "base", sensorVariant = "base", memoryOptions = {} }) {
  const goalObservation = observeWorld(goalState, sensorVariant);
  const rows = seeds.map(seed => {
    const env = createEpisode(seed, { dynamicsVariant, sensorVariant });
    const goal = agent.encode(goalObservation);
    let observation = env.observe();
    const initial = Math.sqrt(distance2(agent.encode(observation), goal));
    let changed = 0, accepted = 0, proposed = 0, rejected = 0;
    for (let step = 0; step < steps; step++) {
      const model = agent.chooseAction(observation, goalObservation, { useMemory: false });
      const memory = agent.chooseAction(observation, goalObservation, { useMemory: true, memoryOptions });
      const regret = actionUtilityRegret(agent, observation, goalObservation, memory, model);
      let action = model.action;
      if (memory.action !== model.action) {
        proposed++;
        if (regret <= threshold) { action = memory.action; accepted++; changed++; }
        else rejected++;
      }
      observation = env.step(action);
    }
    return { seed, improvement: initial - Math.sqrt(distance2(agent.encode(observation), goal)), changed, proposed, accepted, rejected };
  });
  return { threshold, episodes: rows.length, stepsPerEpisode: steps,
    meanImprovement: mean(rows.map(x => x.improvement)),
    changedActionSteps: rows.reduce((s, x) => s + x.changed, 0),
    proposedActionChanges: rows.reduce((s, x) => s + x.proposed, 0),
    acceptedActionChanges: rows.reduce((s, x) => s + x.accepted, 0),
    rejectedActionChanges: rows.reduce((s, x) => s + x.rejected, 0), paired: rows };
}

export function runActionUtilityExperiment(agent, {
  calibrationSeeds = Array.from({ length: 12 }, (_, i) => 13600 + i),
  validationSeeds = Array.from({ length: 12 }, (_, i) => 13700 + i),
  testSeeds = Array.from({ length: 20 }, (_, i) => 13800 + i),
  dynamicsSeeds = Array.from({ length: 12 }, (_, i) => 13900 + i),
  sensorSeeds = Array.from({ length: 12 }, (_, i) => 14000 + i),
  thresholds = [0, 0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.02, 0.05, 0.1],
  memoryOptions = { stateWeights: [1, 1], actionWeight: 0.05, maxDistance: 0.45, bandwidth: 0.08, limit: 5 }
} = {}) {
  const calibration = thresholds.map(threshold => ({ threshold, result: evaluateActionGate(agent, { seeds: calibrationSeeds, threshold, memoryOptions }) }))
    .sort((a, b) => b.result.meanImprovement - a.result.meanImprovement);
  const finalists = calibration.slice(0, 4);
  const validation = finalists.map(x => ({ threshold: x.threshold, result: evaluateActionGate(agent, { seeds: validationSeeds, threshold: x.threshold, memoryOptions }) }))
    .sort((a, b) => b.result.meanImprovement - a.result.meanImprovement);
  const frozenThreshold = validation[0].threshold;
  const evaluateSplit = (seeds, extra = {}) => ({
    gated: evaluateActionGate(agent, { seeds, threshold: frozenThreshold, memoryOptions, ...extra }),
    ungated: evaluateActionGate(agent, { seeds, threshold: Infinity, memoryOptions, ...extra }),
    modelOnly: evaluateActionGate(agent, { seeds, threshold: -1, memoryOptions, ...extra })
  });
  const test = evaluateSplit(testSeeds);
  const changedDynamics = evaluateSplit(dynamicsSeeds, { dynamicsVariant: "changed" });
  const alternateSensors = evaluateSplit(sensorSeeds, { sensorVariant: "alternate" });
  const randomRows = testSeeds.map(seed => {
    const env = createEpisode(seed), goalObservation = observeWorld([0, 0]), goal = agent.encode(goalObservation);
    let observation = env.observe();
    const initial = Math.sqrt(distance2(agent.encode(observation), goal)), rng = createRandom(seed + 9871);
    for (let i = 0; i < 35; i++) observation = env.step(ACTIONS[Math.floor(rng() * ACTIONS.length)]);
    return initial - Math.sqrt(distance2(agent.encode(observation), goal));
  });
  const randomMean = mean(randomRows);
  const disjoint = new Set([...calibrationSeeds, ...validationSeeds, ...testSeeds, ...dynamicsSeeds, ...sensorSeeds]);
  return {
    protocol: { calibrationSeeds, validationSeeds, testSeeds, dynamicsSeeds, sensorSeeds,
      candidateThresholds: thresholds, validationCandidates: finalists.length,
      frozenBeforeTest: true, seedSplitsDisjoint: disjoint.size === calibrationSeeds.length + validationSeeds.length + testSeeds.length + dynamicsSeeds.length + sensorSeeds.length,
      equalEnvironmentActionBudgets: true, actionUtilityDefinition: "base-model score regret of the memory-proposed action relative to the model-only selected action" },
    selection: { frozenThreshold, calibration: calibration.map(x => ({ threshold: x.threshold, meanImprovement: x.result.meanImprovement })), validation: validation.map(x => ({ threshold: x.threshold, meanImprovement: x.result.meanImprovement })) },
    test: { ...test, randomMeanImprovement: randomMean },
    changedDynamics, alternateSensors,
    acceptance: { beatsModelOnly: test.gated.meanImprovement > test.modelOnly.meanImprovement,
      beatsRandom: test.gated.meanImprovement > randomMean,
      gatePass: test.gated.meanImprovement > test.modelOnly.meanImprovement && test.gated.meanImprovement > randomMean },
    limitations: ["Synthetic deterministic simulator; no real-world validity is implied.",
      "Action utility is a calibrated base-model regret bound, not a learned causal value function.",
      "Calibration and validation outcomes are not reused in untouched test evaluation."]
  };
}
