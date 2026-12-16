function assertCategories(categories) {
  if (!Array.isArray(categories) || categories.length < 2 || new Set(categories).size !== categories.length || categories.some(x => typeof x !== 'string' || !x.length)) {
    throw new TypeError('categories must contain at least two unique non-empty strings');
  }
}

function validateDistribution(values, length, name) {
  if (!Array.isArray(values) || values.length !== length || values.some(x => !Number.isFinite(x) || x <= 0)) {
    throw new TypeError(name + ' must contain ' + length + ' finite positive probabilities');
  }
  const sum = values.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 1e-9) throw new RangeError(name + ' must sum to one');
}

function categoryIndex(observation, categories) {
  if (observation === null) return -1;
  const i = categories.indexOf(observation);
  if (i < 0) throw new RangeError('unknown observation category: ' + String(observation));
  return i;
}

export class DirichletCategoricalPredictor {
  constructor({ categories, prior = null } = {}) {
    assertCategories(categories);
    this.categories = [...categories];
    this.prior = prior ? [...prior] : categories.map(() => 1);
    if (this.prior.length !== categories.length || this.prior.some(x => !Number.isFinite(x) || x <= 0)) throw new RangeError('prior must contain one positive finite concentration per category');
    this.counts = categories.map(() => 0);
    this.steps = 0;
  }
  predict() {
    const total = this.prior.reduce((a, b) => a + b, 0) + this.counts.reduce((a, b) => a + b, 0);
    return this.prior.map((x, i) => (x + this.counts[i]) / total);
  }
  observe(observation) {
    const index = categoryIndex(observation, this.categories);
    const predictive = this.predict();
    const probability = index < 0 ? 1 : predictive[index];
    if (index >= 0) this.counts[index] += 1;
    this.steps += 1;
    return Object.freeze({ probability, predictiveProbabilities: predictive, steps: this.steps });
  }
  snapshot() { return Object.freeze({ categories: [...this.categories], prior: [...this.prior], counts: [...this.counts], steps: this.steps }); }
  reset() { this.counts.fill(0); this.steps = 0; }
}

export function categoricalLogLikelihoodRatio({ observation, categories, nullProbabilities, alternativeProbabilities, missingLogRatio = 0 }) {
  assertCategories(categories);
  validateDistribution(nullProbabilities, categories.length, 'nullProbabilities');
  validateDistribution(alternativeProbabilities, categories.length, 'alternativeProbabilities');
  if (!Number.isFinite(missingLogRatio)) throw new TypeError('missingLogRatio must be finite');
  const i = categoryIndex(observation, categories);
  if (i < 0) return missingLogRatio;
  return Math.log(alternativeProbabilities[i]) - Math.log(nullProbabilities[i]);
}

export function mixturePredictiveProbabilities(models, weights) {
  if (!Array.isArray(models) || !models.length || !Array.isArray(weights) || weights.length !== models.length) throw new TypeError('models and weights must be non-empty arrays of equal length');
  const n = models[0]?.length;
  if (!Number.isInteger(n) || n < 2) throw new TypeError('each model must provide at least two category probabilities');
  models.forEach((m, i) => validateDistribution(m, n, 'models[' + i + ']'));
  if (weights.some(w => !Number.isFinite(w) || w < 0) || Math.abs(weights.reduce((a, b) => a + b, 0) - 1) > 1e-9) throw new RangeError('weights must be non-negative and sum to one');
  const result = Array.from({ length: n }, (_, j) => models.reduce((sum, model, i) => sum + weights[i] * model[j], 0));
  validateDistribution(result, n, 'mixture probabilities');
  return result;
}

export function transitionLogLikelihoodRatio({ previousObservation, observation, categories, nullInitial, alternativeInitial, nullTransitions, alternativeTransitions, missingLogRatio = 0 }) {
  assertCategories(categories);
  const n = categories.length;
  validateDistribution(nullInitial, n, 'nullInitial');
  validateDistribution(alternativeInitial, n, 'alternativeInitial');
  if (!Array.isArray(nullTransitions) || !Array.isArray(alternativeTransitions) || nullTransitions.length !== n || alternativeTransitions.length !== n) throw new TypeError('transition matrices must have one row per category');
  nullTransitions.forEach((row, i) => validateDistribution(row, n, 'nullTransitions[' + i + ']'));
  alternativeTransitions.forEach((row, i) => validateDistribution(row, n, 'alternativeTransitions[' + i + ']'));
  if (!Number.isFinite(missingLogRatio)) throw new TypeError('missingLogRatio must be finite');
  const current = categoryIndex(observation, categories);
  if (current < 0) return missingLogRatio;
  const previous = categoryIndex(previousObservation ?? null, categories);
  const nullP = previous < 0 ? nullInitial : nullTransitions[previous];
  const altP = previous < 0 ? alternativeInitial : alternativeTransitions[previous];
  return Math.log(altP[current]) - Math.log(nullP[current]);
}

export class CusumAccumulator {
  constructor({ allowance = 0, resetBelowZero = true } = {}) {
    if (!Number.isFinite(allowance) || allowance < 0) throw new RangeError('allowance must be finite and non-negative');
    this.allowance = allowance;
    this.resetBelowZero = resetBelowZero;
    this.value = 0;
    this.steps = 0;
  }
  update(logEvidence) {
    if (!Number.isFinite(logEvidence)) throw new TypeError('logEvidence must be finite');
    const next = this.value + logEvidence - this.allowance;
    this.value = this.resetBelowZero ? Math.max(0, next) : next;
    this.steps += 1;
    return this.value;
  }
  reset() { this.value = 0; this.steps = 0; }
  snapshot() { return Object.freeze({ value: this.value, steps: this.steps, allowance: this.allowance }); }
}

function logSumExp(values) {
  const max = Math.max(...values);
  if (max === -Infinity) return -Infinity;
  return max + Math.log(values.reduce((sum, x) => sum + Math.exp(x - max), 0));
}

export class BayesianOnlineChangePoint {
  constructor({ categories, prior = null, hazard = 0.01, maxRunLength = 256 } = {}) {
    assertCategories(categories);
    if (!Number.isFinite(hazard) || hazard <= 0 || hazard >= 1) throw new RangeError('hazard must be between zero and one');
    if (!Number.isInteger(maxRunLength) || maxRunLength < 2) throw new RangeError('maxRunLength must be an integer >= 2');
    this.categories = [...categories];
    this.prior = prior ? [...prior] : categories.map(() => 1);
    if (this.prior.length !== categories.length || this.prior.some(x => !Number.isFinite(x) || x <= 0)) throw new RangeError('prior must contain one positive finite concentration per category');
    this.hazard = hazard;
    this.maxRunLength = maxRunLength;
    this.posterior = [1];
    this.counts = [this.prior.map(() => 0)];
    this.steps = 0;
  }
  update(observation) {
    const index = categoryIndex(observation, this.categories);
    const priorTotal = this.prior.reduce((a, b) => a + b, 0);
    const priorPredictive = index < 0 ? 1 : this.prior[index] / priorTotal;
    const logGrowth = [];
    for (let r = 0; r < this.posterior.length; r++) {
      const row = this.counts[r];
      const total = this.prior.reduce((a, b) => a + b, 0) + row.reduce((a, b) => a + b, 0);
      const predictive = index < 0 ? 1 : (this.prior[index] + row[index]) / total;
      logGrowth.push(Math.log(this.posterior[r]) + Math.log(1 - this.hazard) + Math.log(predictive));
    }
    const logChange = logSumExp(this.posterior.map(p => Math.log(p) + Math.log(this.hazard))) + Math.log(priorPredictive);
    const allLogs = [logChange, ...logGrowth];
    const normalizer = logSumExp(allLogs);
    const cpProbability = Math.exp(logChange - normalizer);
    const nextPosterior = allLogs.map(x => Math.exp(x - normalizer));
    const nextCounts = [this.prior.map((x, i) => x + (index === i ? 1 : 0))];
    for (let r = 0; r < this.counts.length; r++) {
      const row = [...this.counts[r]];
      if (index >= 0) row[index] += 1;
      nextCounts.push(row);
    }
    let truncated = false;
    if (nextPosterior.length > this.maxRunLength) {
      truncated = true;
      const keep = this.maxRunLength - 1;
      const tailMass = nextPosterior.slice(keep).reduce((a, b) => a + b, 0);
      const mergedCounts = this.categories.map((_, i) => {
        if (tailMass === 0) return 0;
        return nextPosterior.slice(keep).reduce((sum, mass, j) => sum + mass * nextCounts[keep + j][i], 0) / tailMass;
      });
      this.posterior = [...nextPosterior.slice(0, keep), tailMass];
      this.counts = [...nextCounts.slice(0, keep), mergedCounts];
    } else {
      this.posterior = nextPosterior;
      this.counts = nextCounts;
    }
    this.steps += 1;
    return Object.freeze({ changeProbability: cpProbability, mostLikelyRunLength: this.posterior.indexOf(Math.max(...this.posterior)), posterior: [...this.posterior], truncated });
  }
  reset() { this.posterior = [1]; this.counts = [this.prior.map(() => 0)]; this.steps = 0; }
  snapshot() { return Object.freeze({ steps: this.steps, posterior: [...this.posterior], maxRunLength: this.maxRunLength, hazard: this.hazard }); }
}

export function createSequentialEvidenceState({ categories, nullProbabilities, alternativeProbabilities, cusumAllowance = 0, missingLogRatio = 0 }) {
  assertCategories(categories);
  validateDistribution(nullProbabilities, categories.length, 'nullProbabilities');
  validateDistribution(alternativeProbabilities, categories.length, 'alternativeProbabilities');
  if (!Number.isFinite(cusumAllowance) || cusumAllowance < 0) throw new RangeError('cusumAllowance must be finite and non-negative');
  if (!Number.isFinite(missingLogRatio)) throw new TypeError('missingLogRatio must be finite');
  return Object.freeze({ categories: Object.freeze([...categories]), nullProbabilities: Object.freeze([...nullProbabilities]), alternativeProbabilities: Object.freeze([...alternativeProbabilities]), cusumAllowance, missingLogRatio });
}

export function exactOneSidedBinomialUpper95(successes, trials, confidence = 0.95) {
  if (!Number.isInteger(successes) || !Number.isInteger(trials) || trials <= 0 || successes < 0 || successes > trials) throw new RangeError('successes and trials must be valid integers');
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) throw new RangeError('confidence must be between zero and one');
  if (successes === trials) return 1;
  const alpha = 1 - confidence;
  const cdf = p => {
    let term = Math.pow(1 - p, trials);
    let sum = term;
    for (let k = 0; k < successes; k++) {
      term *= ((trials - k) / (k + 1)) * (p / (1 - p));
      sum += term;
    }
    return sum;
  };
  let lo = 0, hi = 1;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (cdf(mid) > alpha) lo = mid;
    else hi = mid;
  }
  return hi;
}

function deterministicRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
}

function windowMaximum(window) {
  if (!Array.isArray(window) || !window.length || window.some(x => !Number.isFinite(x))) throw new TypeError('each exposure window must be a non-empty finite numeric array');
  let maximum = -Infinity;
  for (const x of window) if (x > maximum) maximum = x;
  return maximum;
}

function pairwiseAuc(positive, negative) {
  let wins = 0, ties = 0;
  for (const p of positive) for (const n of negative) { if (p > n) wins++; else if (p === n) ties++; }
  return (wins + 0.5 * ties) / (positive.length * negative.length);
}

export function equalExposureWindowAuc({ stationaryWindows, eventWindows, bootstrapReplicates = 2000, seed = 97531 }) {
  if (!Array.isArray(stationaryWindows) || !stationaryWindows.length || !Array.isArray(eventWindows) || !eventWindows.length) throw new TypeError('stationaryWindows and eventWindows must be non-empty arrays');
  if (!Number.isInteger(bootstrapReplicates) || bootstrapReplicates < 100) throw new RangeError('bootstrapReplicates must be an integer >= 100');
  const lengths = [...stationaryWindows, ...eventWindows].map(x => x.length);
  if (lengths.some(x => !Number.isInteger(x) || x <= 0) || new Set(lengths).size !== 1) throw new RangeError('all stationary and event windows must have identical positive exposure lengths');
  const stationaryMaxima = stationaryWindows.map(windowMaximum);
  const eventMaxima = eventWindows.map(windowMaximum);
  const estimate = pairwiseAuc(eventMaxima, stationaryMaxima);
  const random = deterministicRandom(seed), samples = [];
  for (let b = 0; b < bootstrapReplicates; b++) {
    const s = Array.from({ length: stationaryMaxima.length }, () => stationaryMaxima[Math.floor(random() * stationaryMaxima.length)]);
    const e = Array.from({ length: eventMaxima.length }, () => eventMaxima[Math.floor(random() * eventMaxima.length)]);
    samples.push(pairwiseAuc(e, s));
  }
  samples.sort((a, b) => a - b);
  const q = p => samples[Math.min(samples.length - 1, Math.ceil(p * samples.length) - 1)];
  return Object.freeze({ estimate, lower95: q(0.025), upper95: q(0.975), stationaryClusters: stationaryMaxima.length, eventClusters: eventMaxima.length, exposureLength: lengths[0], bootstrapReplicates, resampling: 'independent trajectory-cluster bootstrap within each group', pairing: 'unpaired; common random numbers are not assumed' });
}

export const SEQUENTIAL_EVIDENCE_SCHEMA = 'm15.3.6g1e2-5-7-v1';
