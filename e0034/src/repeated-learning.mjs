const MODELS = Object.freeze([
  { id: "positive_slope", predict: x => x },
  { id: "negative_slope", predict: x => -x },
  { id: "quadratic", predict: x => x * x },
  { id: "constant_zero", predict: () => 0 }
]);
const X_VALUES = Object.freeze([-2, -1, 1, 2]);

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function normal(random) {
  const u = Math.max(1e-12, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export class RepeatedLearningAgent {
  constructor({ decay = 0.9 } = {}) {
    if (!Number.isFinite(decay) || decay < 0 || decay >= 1) throw new Error("decay must be in [0, 1)");
    this.decay = decay;
    this.scores = Object.fromEntries(MODELS.map(model => [model.id, 0]));
    this.observations = 0;
    this.trace = [];
  }
  preferredHypothesis() {
    return MODELS.reduce((best, model) =>
      this.scores[model.id] < this.scores[best.id] ? model : best, MODELS[0]);
  }
  predict(x) { return this.preferredHypothesis().predict(x); }
  observe(x, outcome) {
    if (!X_VALUES.includes(x) || !Number.isFinite(outcome)) throw new Error("invalid observation");
    const preferredBefore = this.preferredHypothesis().id;
    const predictions = MODELS.map(model => ({
      id: model.id, prediction: model.predict(x),
      squaredError: (model.predict(x) - outcome) ** 2
    }));
    for (const item of predictions) {
      this.scores[item.id] = this.decay * this.scores[item.id] + (1 - this.decay) * item.squaredError;
    }
    this.observations += 1;
    const record = {
      observation: this.observations, x, outcome,
      preferredBeforeObservation: preferredBefore,
      preferredAfterUpdate: this.preferredHypothesis().id,
      scores: { ...this.scores }
    };
    this.trace.push(record);
    return record;
  }
}

export class NoForgettingAgent {
  constructor() { this.scores = Object.fromEntries(MODELS.map(model => [model.id, 0])); }
  predict(x) {
    const best = MODELS.reduce((current, model) =>
      this.scores[model.id] < this.scores[current.id] ? model : current, MODELS[0]);
    return best.predict(x);
  }
  preferredHypothesis() {
    return MODELS.reduce((best, model) =>
      this.scores[model.id] < this.scores[best.id] ? model : best, MODELS[0]).id;
  }
  observe(x, outcome) {
    for (const model of MODELS) this.scores[model.id] += (model.predict(x) - outcome) ** 2;
  }
}

export function runRepeatedEpisode({ seed = 34001, noiseStd = 0.2, decay = 0.9, shift = false } = {}) {
  if (!Number.isInteger(seed)) throw new Error("seed must be an integer");
  if (!Number.isFinite(noiseStd) || noiseStd <= 0 || noiseStd > 3) throw new Error("noiseStd must be in (0, 1]");
  const random = rng(seed);
  const initialIndex = ((seed - 34001) % MODELS.length + MODELS.length) % MODELS.length;
  const shiftedIndex = (initialIndex + 1) % MODELS.length;
  const initial = MODELS[initialIndex], shifted = MODELS[shiftedIndex];
  const learner = new RepeatedLearningAgent({ decay });
  const cumulative = new NoForgettingAgent();
  const baselinePrediction = x => MODELS.reduce((sum, model) => sum + model.predict(x), 0) / MODELS.length;
  const rows = [];
  let evaluationSnapshot;
  const checkpointSelections = {};
  const noForgettingCheckpoints = {};
  for (let t = 1; t <= 200; t++) {
    const hidden = shift && t > 100 ? shifted : initial;
    const x = X_VALUES[(t - 1) % X_VALUES.length];
    const outcome = hidden.predict(x) + noiseStd * normal(random);
    const predictionBefore = learner.predict(x);
    learner.observe(x, outcome);
    cumulative.observe(x, outcome);
    rows.push({ t, x, outcome, predictionBefore, selectedAfter: learner.preferredHypothesis().id });
    if ([1, 20, 40, 100, 120, 140, 200].includes(t)) {
      checkpointSelections[t] = learner.preferredHypothesis().id;
      noForgettingCheckpoints[t] = cumulative.preferredHypothesis();
    }
    if (t === (shift ? 200 : 100)) {
      evaluationSnapshot = {
        learnerModel: learner.preferredHypothesis(),
        noForgettingModel: MODELS.find(model => model.id === cumulative.preferredHypothesis())
      };
    }
  }
  const evaluationModel = shift ? shifted : initial;
  const probes = X_VALUES.map(x => {
    const target = evaluationModel.predict(x);
    const learned = evaluationSnapshot.learnerModel.predict(x);
    const noForget = evaluationSnapshot.noForgettingModel.predict(x);
    const noMemory = baselinePrediction(x);
    return {
      x, target,
      learnerSquaredError: (learned - target) ** 2,
      noMemorySquaredError: (noMemory - target) ** 2,
      noForgettingSquaredError: (noForget - target) ** 2
    };
  });
  const mean = key => probes.reduce((sum, p) => sum + p[key], 0) / probes.length;
  return {
    seed, condition: shift ? "shift" : "stationary",
    initialHypothesis: initial.id, finalHypothesis: evaluationModel.id,
    shiftAtObservation: shift ? 101 : null,
    observations: rows.length, evaluationWindow: shift ? [181, 200] : [81, 100],
    learnerMse: mean("learnerSquaredError"),
    noMemoryMse: mean("noMemorySquaredError"),
    noForgettingMse: mean("noForgettingSquaredError"),
    finalPreferredHypothesis: evaluationSnapshot.learnerModel.id,
    noForgettingPreferredHypothesis: evaluationSnapshot.noForgettingModel.id,
    checkpointSelections, noForgettingCheckpoints,
    trace: rows
  };
}

export const MODEL_IDS = MODELS.map(model => model.id);
export const PROBE_X_VALUES = X_VALUES;
