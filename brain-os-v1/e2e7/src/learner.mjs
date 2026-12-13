import { ACTIONS, FEATURE_NAMES, FULL_FEATURES, features } from "./world.mjs";

function identity(n, scale) {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => i === j ? scale : 0));
}

function dot(a, b) {
  return a.reduce((sum, value, i) => sum + value * b[i], 0);
}

export class NonlinearLearner {
  constructor({ featureIndices = FULL_FEATURES, priorVariance = 25, noiseVariance = 0.0001, forgetting = 1 } = {}) {
    this.featureIndices = [...featureIndices];
    this.noiseVariance = noiseVariance;
    this.forgetting = forgetting;
    const n = this.featureIndices.length;
    this.covariance = identity(n, priorVariance);
    this.weights = [Array(n).fill(0), Array(n).fill(0)];
    this.observations = 0;
    this.actionCounts = Object.fromEntries(ACTIONS.map(a => [a, 0]));
  }

  observe(state, action, nextState) {
    if (!Array.isArray(state) || state.length !== 2 ||
        !Array.isArray(nextState) || nextState.length !== 2 ||
        !ACTIONS.includes(action)) throw new TypeError("Learner accepts only observed state, action, and next state.");
    const phi = features(state, action, this.featureIndices);
    const pPhi = this.covariance.map(row => dot(row, phi));
    const denominator = this.forgetting * this.noiseVariance + dot(phi, pPhi);
    const gain = pPhi.map(value => value / denominator);
    const prediction = this.weights.map(row => dot(row, phi));
    for (let output = 0; output < 2; output++) {
      const error = nextState[output] - prediction[output];
      this.weights[output] = this.weights[output].map((w, i) => w + gain[i] * error);
    }
    const n = phi.length;
    this.covariance = this.covariance.map((row, i) =>
      row.map((value, j) => (value - gain[i] * pPhi[j]) / this.forgetting));
    this.observations += 1;
    this.actionCounts[action] += 1;
  }

  predict(state, action) {
    const phi = features(state, action, this.featureIndices);
    return this.weights.map(row => dot(row, phi));
  }

  informationGain(state, action) {
    const phi = features(state, action, this.featureIndices);
    const pPhi = this.covariance.map(row => dot(row, phi));
    return Math.log1p(Math.max(0, dot(phi, pPhi)) / this.noiseVariance);
  }

  selectAction(state) {
    const minimumCoverage = 8;
    const underCovered = ACTIONS.filter(a => this.actionCounts[a] < minimumCoverage);
    const candidates = underCovered.length ? underCovered : ACTIONS;
    return candidates.reduce((best, action) =>
      this.informationGain(state, action) > this.informationGain(state, best) ? action : best,
    candidates[0]);
  }

  mechanismSupport(threshold = 0.05) {
    const support = [];
    for (let i = 0; i < this.featureIndices.length; i++) {
      if (Math.max(...this.weights.map(row => Math.abs(row[i]))) >= threshold) {
        support.push(FEATURE_NAMES[this.featureIndices[i]]);
      }
    }
    return support;
  }
}
