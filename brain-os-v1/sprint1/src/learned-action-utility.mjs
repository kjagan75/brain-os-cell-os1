import { ACTIONS, createEpisode, createRandom, observeWorld } from "./world.mjs";

const mean = xs => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
const distance2 = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
const goalDistance = (agent, observation, goal) => Math.sqrt(distance2(agent.encode(observation), goal));

export function collectActionUtilityExperience(agent, {
  seeds, steps = 80, goalState = [0, 0], dynamicsVariant = "base", sensorVariant = "base"
}) {
  const goal = agent.encode(observeWorld(goalState, sensorVariant));
  const rows = [];
  for (const seed of seeds) {
    const env = createEpisode(seed, { dynamicsVariant, sensorVariant });
    const rng = createRandom(seed ^ 0x5f3759df);
    let observation = env.observe();
    for (let step = 0; step < steps; step++) {
      const action = ACTIONS[Math.floor(rng() * ACTIONS.length)];
      const before = agent.encode(observation);
      const nextObservation = env.step(action);
      const after = agent.encode(nextObservation);
      rows.push({
        z: before, action,
        utility: Math.sqrt(distance2(before, goal)) - Math.sqrt(distance2(after, goal)),
        seed, step
      });
      observation = nextObservation;
    }
  }
  return rows;
}

// Non-parametric action-conditioned utility model. Its uncertainty combines
// local outcome dispersion, finite effective support, and a distance penalty.
export class ActionUtilityModel {
  constructor(rows, {
    stateBandwidth = 0.18, actionBandwidth = 0.30, limit = 32,
    maxDistance = 0.65, minEffectiveSupport = 2
  } = {}) {
    if (!Array.isArray(rows) || rows.length < 20) throw new Error("utility model requires at least 20 observed action outcomes");
    this.rows = rows.map(r => ({ z: [...r.z], action: r.action, utility: r.utility }));
    this.byAction = new Map();
    for (const row of this.rows) {
      if (!this.byAction.has(row.action)) this.byAction.set(row.action, []);
      this.byAction.get(row.action).push(row);
    }
    this.stateBandwidth = stateBandwidth;
    this.actionBandwidth = actionBandwidth;
    this.limit = limit;
    this.maxDistance = maxDistance;
    this.minEffectiveSupport = minEffectiveSupport;
  }
  estimate(z, action) {
    // Actions are discrete in this environment; condition on exact action first.
    // This avoids blending outcomes from semantically different controls.
    const neighbors = (this.byAction.get(action) ?? []).map(row => {
      const stateDistance = distance2(z, row.z);
      const distance = stateDistance / (this.stateBandwidth ** 2);
      return { ...row, distance, weight: Math.exp(-0.5 * distance) };
    }).sort((a, b) => a.distance - b.distance).slice(0, this.limit);
    const local = neighbors.filter(x => x.distance <= this.maxDistance ** 2);
    if (!local.length) return { supported: false, mean: 0, standardError: Infinity, effectiveSupport: 0, nearestDistance: neighbors[0]?.distance ?? Infinity, samples: 0 };
    const total = local.reduce((s, x) => s + x.weight, 0);
    const sumSquares = local.reduce((s, x) => s + x.weight ** 2, 0);
    const effectiveSupport = sumSquares > 0 ? total ** 2 / sumSquares : 0;
    const utilityMean = local.reduce((s, x) => s + x.weight * x.utility, 0) / total;
    const variance = local.reduce((s, x) => s + x.weight * (x.utility - utilityMean) ** 2, 0) / total;
    const nearestDistance = Math.sqrt(local[0].distance);
    const supportPenalty = 0.0025 / Math.max(1, effectiveSupport);
    const distancePenalty = 0.001 * nearestDistance ** 2;
    const standardError = Math.sqrt(variance / Math.max(1, effectiveSupport) + supportPenalty + distancePenalty);
    return {
      supported: effectiveSupport >= this.minEffectiveSupport,
      mean: utilityMean, standardError, effectiveSupport, nearestDistance, samples: local.length
    };
  }
  toJSON() {
    return {
      samples: this.rows.length, stateBandwidth: this.stateBandwidth,
      actionBandwidth: this.actionBandwidth, limit: this.limit,
      maxDistance: this.maxDistance, minEffectiveSupport: this.minEffectiveSupport
    };
  }
}

export function selectActionWithUtilityGate(agent, observation, goal, utilityModel, {
  confidenceMultiplier = 1, memoryOptions = {}
} = {}) {
  const modelChoice = agent.chooseAction(observation, goal, { useMemory: false });
  const memoryChoice = agent.chooseAction(observation, goal, { useMemory: true, memoryOptions });
  if (modelChoice.action === memoryChoice.action) {
    return { action: modelChoice.action, accepted: false, reason: "same-action", modelChoice, memoryChoice };
  }
  const z = agent.encode(observation);
  const modelUtility = utilityModel.estimate(z, modelChoice.action);
  const memoryUtility = utilityModel.estimate(z, memoryChoice.action);
  if (!modelUtility.supported || !memoryUtility.supported) {
    return { action: modelChoice.action, accepted: false, reason: "insufficient-support", modelChoice, memoryChoice, modelUtility, memoryUtility };
  }
  const advantage = memoryUtility.mean - modelUtility.mean;
  const uncertainty = Math.sqrt(modelUtility.standardError ** 2 + memoryUtility.standardError ** 2);
  const lowerConfidenceAdvantage = advantage - confidenceMultiplier * uncertainty;
  const accepted = lowerConfidenceAdvantage > 0;
  return {
    action: accepted ? memoryChoice.action : modelChoice.action,
    accepted, reason: accepted ? "positive-lower-confidence-utility-advantage" : "utility-advantage-not-confident",
    modelChoice, memoryChoice, modelUtility, memoryUtility, estimatedAdvantage: advantage,
    uncertainty, lowerConfidenceAdvantage
  };
}

function evaluatePolicy(agent, seeds, utilityModel, {
  mode, confidenceMultiplier = 1, steps = 35, goalState = [0, 0],
  dynamicsVariant = "base", sensorVariant = "base",
  memoryOptions = { stateWeights: [1, 1], actionWeight: 0.05, maxDistance: 0.45, bandwidth: 0.08, limit: 5 }
}) {
  const goalObservation = observeWorld(goalState, sensorVariant);
  const goal = agent.encode(goalObservation);
  const rows = seeds.map(seed => {
    const env = createEpisode(seed, { dynamicsVariant, sensorVariant });
    const rng = createRandom(seed + 9871);
    let observation = env.observe();
    const initial = goalDistance(agent, observation, goal);
    let proposed = 0, accepted = 0, unsupported = 0, uncertain = 0;
    for (let step = 0; step < steps; step++) {
      let action;
      if (mode === "random") {
        action = ACTIONS[Math.floor(rng() * ACTIONS.length)];
      } else if (mode === "model") {
        action = agent.chooseAction(observation, goal, { useMemory: false }).action;
      } else if (mode === "ungated-memory") {
        action = agent.chooseAction(observation, goal, { useMemory: true, memoryOptions }).action;
      } else {
        const choice = selectActionWithUtilityGate(agent, observation, goal, utilityModel, { confidenceMultiplier, memoryOptions });
        if (choice.memoryChoice && choice.memoryChoice.action !== choice.modelChoice.action) proposed++;
        if (choice.accepted) accepted++;
        if (choice.reason === "insufficient-support") unsupported++;
        if (choice.reason === "utility-advantage-not-confident") uncertain++;
        action = choice.action;
      }
      observation = env.step(action);
    }
    return {
      seed, improvement: initial - goalDistance(agent, observation, goal),
      proposed, accepted, unsupported, uncertain
    };
  });
  return {
    mode, episodes: rows.length, stepsPerEpisode: steps,
    meanImprovement: mean(rows.map(x => x.improvement)),
    totalProposed: rows.reduce((s, x) => s + x.proposed, 0),
    totalAccepted: rows.reduce((s, x) => s + x.accepted, 0),
    totalUnsupported: rows.reduce((s, x) => s + x.unsupported, 0),
    totalUncertain: rows.reduce((s, x) => s + x.uncertain, 0),
    paired: rows
  };
}

const pairedDelta = (a, b) => a.paired.map((x, i) => x.improvement - b.paired[i].improvement);
const summarizeDelta = values => {
  const m = mean(values);
  const variance = values.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, values.length - 1);
  const se = Math.sqrt(variance / Math.max(1, values.length));
  return { mean: m, standardError: se, approximate95Interval: [m - 1.96 * se, m + 1.96 * se] };
};

export function runLearnedActionUtilityExperiment(agent, {
  calibrationSeeds = Array.from({ length: 24 }, (_, i) => 14100 + i),
  validationSeeds = Array.from({ length: 16 }, (_, i) => 14200 + i),
  testSeeds = Array.from({ length: 30 }, (_, i) => 14300 + i),
  changedDynamicsSeeds = Array.from({ length: 16 }, (_, i) => 14400 + i),
  alternateSensorSeeds = Array.from({ length: 16 }, (_, i) => 14500 + i),
  calibrationSteps = 80,
  confidenceMultipliers = [0, 0.5, 1, 1.5, 2, 3],
  supportSettings = [2, 3, 4],
  memoryOptions = { stateWeights: [1, 1], actionWeight: 0.05, maxDistance: 0.45, bandwidth: 0.08, limit: 5 }
} = {}) {
  const experience = collectActionUtilityExperience(agent, { seeds: calibrationSeeds, steps: calibrationSteps });
  const candidates = [];
  for (const minEffectiveSupport of supportSettings) {
    const utilityModel = new ActionUtilityModel(experience, { minEffectiveSupport });
    for (const confidenceMultiplier of confidenceMultipliers) {
      const validation = evaluatePolicy(agent, validationSeeds, utilityModel, { mode: "gated", confidenceMultiplier, memoryOptions });
      candidates.push({ minEffectiveSupport, confidenceMultiplier, validation });
    }
  }
  candidates.sort((a, b) => b.validation.meanImprovement - a.validation.meanImprovement);
  const selected = candidates[0];
  const frozenUtilityModel = new ActionUtilityModel(experience, { minEffectiveSupport: selected.minEffectiveSupport });
  const frozen = { minEffectiveSupport: selected.minEffectiveSupport, confidenceMultiplier: selected.confidenceMultiplier };
  const evaluateSplit = (seeds, extra = {}) => {
    const common = { memoryOptions, ...extra };
    const gated = evaluatePolicy(agent, seeds, frozenUtilityModel, { mode: "gated", ...frozen, ...common });
    const model = evaluatePolicy(agent, seeds, frozenUtilityModel, { mode: "model", ...common });
    const ungated = evaluatePolicy(agent, seeds, frozenUtilityModel, { mode: "ungated-memory", ...common });
    const random = evaluatePolicy(agent, seeds, frozenUtilityModel, { mode: "random", ...common });
    return { gated, modelOnly: model, ungatedMemory: ungated, random };
  };
  const test = evaluateSplit(testSeeds);
  const changedDynamics = evaluateSplit(changedDynamicsSeeds, { dynamicsVariant: "changed" });
  const alternateSensors = evaluateSplit(alternateSensorSeeds, { sensorVariant: "alternate" });
  const gatedVsModel = summarizeDelta(pairedDelta(test.gated, test.modelOnly));
  const gatedVsRandom = summarizeDelta(pairedDelta(test.gated, test.random));
  const disjoint = new Set([...calibrationSeeds, ...validationSeeds, ...testSeeds, ...changedDynamicsSeeds, ...alternateSensorSeeds]);
  const seedCount = calibrationSeeds.length + validationSeeds.length + testSeeds.length + changedDynamicsSeeds.length + alternateSensorSeeds.length;
  return {
    protocol: {
      calibrationSeeds, validationSeeds, testSeeds, changedDynamicsSeeds, alternateSensorSeeds,
      calibrationSteps, calibrationExperienceCount: experience.length,
      frozenBeforeTest: true, seedSplitsDisjoint: disjoint.size === seedCount,
      equalPolicyActionBudgets: true,
      utilityTarget: "observed one-step reduction in latent goal distance for the executed action",
      uncertainty: "local weighted outcome dispersion plus effective-support and distance penalties",
      abstention: "fallback to model-only when either action lacks support or the memory action's lower-confidence utility advantage is not positive"
    },
    utilityModel: frozenUtilityModel.toJSON(),
    selection: {
      frozen, validationMeanImprovement: selected.validation.meanImprovement,
      validationCandidates: candidates.map(x => ({
        minEffectiveSupport: x.minEffectiveSupport,
        confidenceMultiplier: x.confidenceMultiplier,
        meanImprovement: x.validation.meanImprovement,
        acceptedActions: x.validation.totalAccepted,
        unsupported: x.validation.totalUnsupported,
        uncertain: x.validation.totalUncertain
      }))
    },
    test, changedDynamics, alternateSensors,
    pairedEvidence: { gatedVsModelOnly: gatedVsModel, gatedVsRandom },
    acceptance: {
      beatsModelOnly: gatedVsModel.approximate95Interval[0] > 0,
      beatsRandom: gatedVsRandom.approximate95Interval[0] > 0,
      nonzeroMemoryUse: test.gated.totalAccepted > 0,
      gatePass: gatedVsModel.approximate95Interval[0] > 0 &&
        gatedVsRandom.approximate95Interval[0] > 0 && test.gated.totalAccepted > 0
    },
    limitations: [
      "Synthetic controlled environment; no real-world validity is implied.",
      "The utility estimator is non-parametric and learns one-step goal-distance utility from executed calibration actions; it is not a general long-horizon value function.",
      "Approximate paired intervals are descriptive; larger independent replications are needed for strong statistical claims."
    ]
  };
}
