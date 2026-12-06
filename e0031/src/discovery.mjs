const ACTION_COUNT = 5;
const PRIOR_MEAN = 0.5;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}

function normal(random) {
  const u = Math.max(1e-12, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// The learner receives only observe(action). The hidden reward mapping stays in this closure.
function createHiddenTask(seed, noiseStd) {
  const random = rng(seed ^ 0x6d2b79f5);
  const means = Array.from({ length: ACTION_COUNT }, () => 0.15 + random() * 0.7);
  for (let i = ACTION_COUNT - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [means[i], means[j]] = [means[j], means[i]];
  }
  const observe = (action) => clamp(means[action] + noiseStd * normal(random));
  const evaluate = (predictions, holdoutSamples, randomAction) => {
    let learnedSquaredError = 0;
    let priorSquaredError = 0;
    let sampleCount = 0;
    for (let action = 0; action < ACTION_COUNT; action++) {
      for (let i = 0; i < holdoutSamples; i++) {
        const outcome = observe(action);
        learnedSquaredError += (predictions[action] - outcome) ** 2;
        priorSquaredError += (PRIOR_MEAN - outcome) ** 2;
        sampleCount++;
      }
    }
    const trueBest = means.indexOf(Math.max(...means));
    const learnedBest = predictions.indexOf(Math.max(...predictions));
    return {
      learnedHoldoutMse: learnedSquaredError / sampleCount,
      priorHoldoutMse: priorSquaredError / sampleCount,
      learnedBestActionCorrect: learnedBest === trueBest,
      randomChoiceCorrect: randomAction === trueBest,
      scriptedLookupCorrect: 0 === trueBest,
      hiddenBestAction: trueBest
    };
  };
  return Object.freeze({ observe, evaluate });
}

export class IndependentDiscoveryAgent {
  constructor({ actionCount = ACTION_COUNT, exploration = 0.16 } = {}) {
    if (!Number.isInteger(actionCount) || actionCount < 2) throw new Error("actionCount must be at least 2");
    if (!Number.isFinite(exploration) || exploration < 0) throw new Error("exploration must be non-negative");
    this.beliefs = Array.from({ length: actionCount }, () => ({ count: 0, mean: PRIOR_MEAN, m2: 0 }));
    this.exploration = exploration;
    this.totalObservations = 0;
    this.history = [];
  }

  formHypotheses() {
    const total = Math.max(1, this.totalObservations);
    return this.beliefs.map((belief, action) => {
      const uncertainty = belief.count === 0
        ? Infinity
        : this.exploration * Math.sqrt((2 * Math.log(total + 1)) / belief.count);
      return {
        action,
        predictedMean: belief.mean,
        observations: belief.count,
        uncertainty,
        upperBound: belief.mean + uncertainty
      };
    });
  }

  identifyKnowledgeGap(hypotheses) {
    const unknown = hypotheses.filter((hypothesis) => hypothesis.observations === 0);
    if (unknown.length) return { type: "unobserved_action", action: unknown[0].action };
    const ranked = [...hypotheses].sort((a, b) => b.uncertainty - a.uncertainty);
    return {
      type: "uncertainty_reduction",
      action: ranked[0].action,
      uncertainty: ranked[0].uncertainty
    };
  }

  selectExperiment(hypotheses) {
    return hypotheses.reduce((best, candidate) =>
      candidate.upperBound > best.upperBound ? candidate : best
    ).action;
  }

  updateBelief(action, observation) {
    const belief = this.beliefs[action];
    belief.count++;
    const delta = observation - belief.mean;
    belief.mean += delta / belief.count;
    belief.m2 += delta * (observation - belief.mean);
    this.totalObservations++;
  }

  step(observe) {
    const hypotheses = this.formHypotheses();
    const knowledgeGap = this.identifyKnowledgeGap(hypotheses);
    const experiment = this.selectExperiment(hypotheses);
    const prediction = this.beliefs[experiment].mean;
    const observation = observe(experiment);
    this.updateBelief(experiment, observation);
    this.history.push({
      step: this.totalObservations,
      knowledgeGap,
      hypotheses,
      experiment,
      prediction,
      observation,
      updatedBelief: { ...this.beliefs[experiment] }
    });
    return this.history[this.history.length - 1];
  }

  getPredictions() {
    return this.beliefs.map((belief) => belief.mean);
  }

  getKnowledge() {
    return this.beliefs.map((belief, action) => ({
      action,
      observations: belief.count,
      predictedMean: belief.mean,
      sampleVariance: belief.count > 1 ? belief.m2 / (belief.count - 1) : null
    }));
  }
}

export function runDiscoveryEpisode({
  seed = 18029,
  trainingSteps = 120,
  holdoutSamples = 20,
  noiseStd = 0.08,
  exploration = 0.16
} = {}) {
  if (!Number.isInteger(trainingSteps) || trainingSteps < ACTION_COUNT) throw new Error("trainingSteps must be at least the number of actions");
  if (!Number.isInteger(holdoutSamples) || holdoutSamples < 1) throw new Error("holdoutSamples must be positive");
  if (!Number.isFinite(noiseStd) || noiseStd <= 0 || noiseStd > 0.25) throw new Error("noiseStd must be in (0, 0.25]");
  const task = createHiddenTask(seed, noiseStd);
  const agent = new IndependentDiscoveryAgent({ exploration });
  const choiceRandom = rng(seed ^ 0x13579bdf);
  for (let i = 0; i < trainingSteps; i++) agent.step(task.observe);
  const randomAction = Math.floor(choiceRandom() * ACTION_COUNT);
  const evaluation = task.evaluate(agent.getPredictions(), holdoutSamples, randomAction);
  return {
    seed,
    trainingSteps,
    holdoutSamples,
    noiseStd,
    observations: agent.totalObservations,
    knowledge: agent.getKnowledge(),
    predictions: agent.getPredictions(),
    evaluation,
    trace: agent.history
  };
}
