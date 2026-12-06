const MODELS = Object.freeze([
  { id: "linear_positive", predict: x => x },
  { id: "linear_negative", predict: x => -x },
  { id: "quadratic", predict: x => x * x },
  { id: "zero", predict: () => 0 },
  { id: "affine_positive", predict: x => 0.5 * x + 1 },
  { id: "affine_negative", predict: x => -0.5 * x - 1 },
  { id: "cubic_scaled", predict: x => 0.5 * x * x * x },
  { id: "absolute_offset", predict: x => Math.abs(x) - 0.5 }
]);
const XS = Object.freeze([-2, -1, 1, 2]);

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function normal(random) {
  const u = Math.max(1e-12, random()), v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export class IntegratedLearner {
  constructor({ decay = 0.85, expandThreshold = 1.5 } = {}) {
    if (!(decay >= 0 && decay < 1)) throw new Error("decay must be in [0, 1)");
    if (!(expandThreshold > 0)) throw new Error("expandThreshold must be positive");
    this.decay = decay;
    this.expandThreshold = expandThreshold;
    this.active = new Set(["linear_positive", "linear_negative"]);
    this.scores = Object.fromEntries(MODELS.map(model => [model.id, 0]));
    this.inputCounts = Object.fromEntries(XS.map(x => [x, 0]));
    this.badStreak = 0;
    this.expanded = false;
    this.observations = 0;
    this.trace = [];
  }
  preferredHypothesis() {
    return MODELS.filter(model => this.active.has(model.id)).reduce((best, model) =>
      this.scores[model.id] < this.scores[best.id] ? model : best);
  }
  predict(x) { return this.preferredHypothesis().predict(x); }
  chooseExperiment() {
    const active = MODELS.filter(model => this.active.has(model.id));
    return XS.map(x => {
      const predictions = active.map(model => model.predict(x));
      const mean = predictions.reduce((sum, value) => sum + value, 0) / predictions.length;
      const disagreement = predictions.reduce((sum, value) => sum + (value - mean) ** 2, 0) / predictions.length;
      return { x, score: disagreement / (1 + this.inputCounts[x]) };
    }).sort((a, b) => b.score - a.score || XS.indexOf(a.x) - XS.indexOf(b.x))[0].x;
  }
  observe(x, outcome) {
    if (!XS.includes(x) || !Number.isFinite(outcome)) throw new Error("invalid observation");
    const preferredBefore = this.preferredHypothesis().id;
    const prediction = this.predict(x);
    const residual = Math.abs(prediction - outcome);
    this.badStreak = residual > this.expandThreshold ? this.badStreak + 1 : 0;
    for (const model of MODELS) {
      this.scores[model.id] = this.decay * this.scores[model.id] +
        (1 - this.decay) * (model.predict(x) - outcome) ** 2;
    }
    this.inputCounts[x] += 1;
    this.observations += 1;
    if (!this.expanded && this.badStreak >= 2) {
      this.active = new Set(MODELS.map(model => model.id));
      this.expanded = true;
    }
    const preferredAfter = this.preferredHypothesis().id;
    const record = { observation: this.observations, x, outcome, prediction,
      preferredBefore, preferredAfter, residual, expanded: this.expanded };
    this.trace.push(record);
    return record;
  }
}

class CumulativeLearner {
  constructor(modelIds = MODELS.map(model => model.id)) {
    this.models = MODELS.filter(model => modelIds.includes(model.id));
    this.scores = Object.fromEntries(this.models.map(model => [model.id, 0]));
  }
  preferredHypothesis() {
    return this.models.reduce((best, model) =>
      this.scores[model.id] < this.scores[best.id] ? model : best);
  }
  observe(x, outcome) {
    for (const model of this.models) {
      this.scores[model.id] += (model.predict(x) - outcome) ** 2;
    }
  }
}

export function runValidationEpisode({ seed = 35001, noiseStd = 0.8, shift = false } = {}) {
  if (!Number.isInteger(seed)) throw new Error("seed must be an integer");
  if (!(noiseStd > 0 && noiseStd <= 2)) throw new Error("noiseStd must be in (0, 2]");
  const random = rng(seed);
  const initialIndex = ((seed - 35001) % MODELS.length + MODELS.length) % MODELS.length;
  const shiftedIndex = (initialIndex + 1) % MODELS.length;
  const initial = MODELS[initialIndex], shifted = MODELS[shiftedIndex];
  const learner = new IntegratedLearner();
  const noForgetting = new CumulativeLearner();
  const closedSet = new CumulativeLearner(["linear_positive", "linear_negative"]);
  const history = [];
  let stationaryCheckpoint, shiftCheckpoint;
  for (let t = 1; t <= 100; t++) {
    const hidden = shift && t > 60 ? shifted : initial;
    const x = learner.chooseExperiment();
    const outcome = hidden.predict(x) + noiseStd * normal(random);
    const prediction = learner.predict(x);
    learner.observe(x, outcome);
    noForgetting.observe(x, outcome);
    closedSet.observe(x, outcome);
    history.push({ t, x, outcome, prediction, selected: learner.preferredHypothesis().id, expanded: learner.expanded });
    if (t === 20) {
      stationaryCheckpoint = {
        agent: learner.preferredHypothesis().id,
        noForgetting: noForgetting.preferredHypothesis().id,
        closedSet: closedSet.preferredHypothesis().id
      };
    }
    if (t === 80) {
      shiftCheckpoint = {
        agent: learner.preferredHypothesis().id,
        noForgetting: noForgetting.preferredHypothesis().id,
        closedSet: closedSet.preferredHypothesis().id
      };
    }
  }
  const target = shift ? shifted : initial;
  const finalAgent = learner.preferredHypothesis();
  const finalNoForgetting = noForgetting.preferredHypothesis();
  const finalClosedSet = closedSet.preferredHypothesis();
  const mse = model => XS.reduce((sum, x) => sum + (model.predict(x) - target.predict(x)) ** 2, 0) / XS.length;
  return {
    seed, condition: shift ? "shifted" : "stationary",
    initialModel: initial.id, targetModel: target.id,
    expanded: learner.expanded, observations: history.length,
    stationaryCheckpoint, shiftCheckpoint,
    finalAgentModel: finalAgent.id, finalNoForgettingModel: finalNoForgetting.id,
    finalClosedSetModel: finalClosedSet.id,
    agentCorrect: Number(finalAgent.id === target.id),
    noForgettingCorrect: Number(finalNoForgetting.id === target.id),
    closedSetCorrect: Number(finalClosedSet.id === target.id),
    agentMse: mse(finalAgent), noForgettingMse: mse(finalNoForgetting), closedSetMse: mse(finalClosedSet),
    trace: history
  };
}

export const MODEL_IDS = MODELS.map(model => model.id);
export const INPUT_VALUES = XS;
