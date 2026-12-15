/**
 * M15.3.6A: categorical Bayesian transition confidence.
 *
 * This module is deliberately independent of the live TransitionModel and
 * planner. It defines the Key-Lock v1 outcome vocabulary and computes
 * Dirichlet-multinomial posterior predictions without changing runtime policy.
 */

export const TRANSITION_OUTCOME_SCHEMA = 'key-lock-transition-v1';
export const DEFAULT_PRIOR_ALPHA = 0.5;
export const OTHER_OUTCOME_KEY = '__OTHER__';

const ACTION_DELTA = Object.freeze({
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0]
});
const VALID_TILES = new Set(['#', '.', 'K', 'D', 'G', '>']);
const EPSILON = 1e-14;
const MAX_ITERATIONS = 200;

export function transitionContextKey({ targetTile, hasKey, action }) {
  validateContext({ targetTile, hasKey, action });
  return [targetTile, hasKey ? 1 : 0, action].join('|');
}

export function transitionOutcomeKey({ deltaX, deltaY, nextHasKey }) {
  if (!Number.isInteger(deltaX) || !Number.isInteger(deltaY) ||
      typeof nextHasKey !== 'boolean') {
    throw new TypeError('transition outcome requires integer displacement and boolean nextHasKey');
  }
  return [deltaX, deltaY, nextHasKey ? 1 : 0].join('|');
}

function outcome(deltaX, deltaY, nextHasKey) {
  return Object.freeze({
    deltaX, deltaY, nextHasKey,
    key: transitionOutcomeKey({ deltaX, deltaY, nextHasKey })
  });
}

/**
 * Returns only outcomes possible under the current Key-Lock transition rules.
 * The caller adds OTHER_OUTCOME_KEY as a residual category to retain probability
 * mass for unmodelled outcomes and context misspecification.
 *
 * A conveyor's post-entry cell is not part of the current context. Therefore
 * both a blocked push and a successful push are represented as possible outcomes.
 */
export function getTransitionOutcomeCategories({ targetTile, hasKey, action }) {
  validateContext({ targetTile, hasKey, action });
  const [dx, dy] = ACTION_DELTA[action];

  if (targetTile === '#' || (targetTile === 'D' && !hasKey)) {
    return [outcome(0, 0, hasKey)];
  }

  const nextHasKey = hasKey || targetTile === 'K';
  const base = outcome(dx, dy, nextHasKey);
  if (targetTile !== '>') return [base];

  const pushedWithoutKeyChange = outcome(dx + 1, dy, nextHasKey);
  const categories = [base, pushedWithoutKeyChange];
  // The cell beyond the conveyor is absent from the model context. It could
  // contain the key, so retain that possible state transition when no key held.
  if (!hasKey) categories.push(outcome(dx + 1, dy, true));
  return [...new Map(categories.map(item => [item.key, item])).values()];
}

function validateContext({ targetTile, hasKey, action }) {
  if (!VALID_TILES.has(targetTile)) {
    throw new TypeError('targetTile must be one of #, ., K, D, G, >; unknown tiles are not valid contexts');
  }
  if (typeof hasKey !== 'boolean') throw new TypeError('hasKey must be boolean');
  if (!Object.hasOwn(ACTION_DELTA, action)) throw new TypeError('action must be up, right, down or left');
}

function validatePriorAlpha(alpha) {
  if (!(Number.isFinite(alpha) && alpha > 0)) {
    throw new RangeError('priorAlpha must be a finite positive number');
  }
}

/**
 * Lanczos log-gamma approximation, used only for the Beta posterior CDF.
 */
function logGamma(z) {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7
  ];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  let x = 0.99999999999980993;
  const shifted = z - 1;
  for (let i = 0; i < coefficients.length; i++) x += coefficients[i] / (shifted + i + 1);
  const t = shifted + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaContinuedFraction(a, b, x) {
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - qab * x / qap;
  if (Math.abs(d) < EPSILON) d = EPSILON;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= MAX_ITERATIONS; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < EPSILON) d = EPSILON;
    c = 1 + aa / c;
    if (Math.abs(c) < EPSILON) c = EPSILON;
    d = 1 / d;
    h *= d * c;

    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < EPSILON) d = EPSILON;
    c = 1 + aa / c;
    if (Math.abs(c) < EPSILON) c = EPSILON;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 3e-14) return h;
  }
  throw new Error('incomplete beta continued fraction did not converge');
}

export function regularizedIncompleteBeta(x, a, b) {
  if (!(Number.isFinite(a) && a > 0 && Number.isFinite(b) && b > 0)) {
    throw new RangeError('beta parameters must be finite and positive');
  }
  if (!(Number.isFinite(x) && x >= 0 && x <= 1)) {
    throw new RangeError('x must be between zero and one');
  }
  if (x === 0) return 0;
  if (x === 1) return 1;

  const logFront = logGamma(a + b) - logGamma(a) - logGamma(b) +
    a * Math.log(x) + b * Math.log1p(-x);
  const front = Math.exp(logFront);
  if (x < (a + 1) / (a + b + 2)) {
    return front * betaContinuedFraction(a, b, x) / a;
  }
  return 1 - front * betaContinuedFraction(b, a, 1 - x) / b;
}

export function betaQuantile(probability, a, b) {
  if (!(Number.isFinite(probability) && probability >= 0 && probability <= 1)) {
    throw new RangeError('probability must be between zero and one');
  }
  if (probability === 0) return 0;
  if (probability === 1) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (regularizedIncompleteBeta(mid, a, b) < probability) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

export class DirichletTransitionEstimator {
  constructor({ priorAlpha = DEFAULT_PRIOR_ALPHA } = {}) {
    validatePriorAlpha(priorAlpha);
    this.priorAlpha = priorAlpha;
    this.counts = new Map();
    this.unexpectedOutcomes = new Map();
  }

  observe({ targetTile, hasKey, action, deltaX, deltaY, nextHasKey }) {
    const context = { targetTile, hasKey, action };
    const contextKey = transitionContextKey(context);
    const observedKey = transitionOutcomeKey({ deltaX, deltaY, nextHasKey });
    const allowed = new Set(getTransitionOutcomeCategories(context).map(item => item.key));
    if (!this.counts.has(contextKey)) this.counts.set(contextKey, new Map());
    const contextCounts = this.counts.get(contextKey);

    if (allowed.has(observedKey)) {
      contextCounts.set(observedKey, (contextCounts.get(observedKey) ?? 0) + 1);
      return { contextKey, outcomeKey: observedKey, unexpected: false };
    }

    contextCounts.set(OTHER_OUTCOME_KEY, (contextCounts.get(OTHER_OUTCOME_KEY) ?? 0) + 1);
    const unexpectedKey = contextKey + '::' + observedKey;
    this.unexpectedOutcomes.set(unexpectedKey, (this.unexpectedOutcomes.get(unexpectedKey) ?? 0) + 1);
    return { contextKey, outcomeKey: OTHER_OUTCOME_KEY, unexpected: true };
  }

  estimate({ targetTile, hasKey, action }) {
    const context = { targetTile, hasKey, action };
    const contextKey = transitionContextKey(context);
    const exactCategories = getTransitionOutcomeCategories(context);
    const categories = [
      ...exactCategories.map(item => ({ key: item.key, outcome: item })),
      { key: OTHER_OUTCOME_KEY, outcome: null }
    ];
    const counts = this.counts.get(contextKey) ?? new Map();
    const support = [...counts.values()].reduce((sum, count) => sum + count, 0);
    const posterior = categories.map(category => ({
      ...category,
      count: counts.get(category.key) ?? 0,
      alpha: (counts.get(category.key) ?? 0) + this.priorAlpha
    }));
    const totalAlpha = posterior.reduce((sum, item) => sum + item.alpha, 0);
    const probabilities = posterior.map(item => ({
      key: item.key,
      outcome: item.outcome,
      count: item.count,
      posteriorAlpha: item.alpha,
      probability: item.alpha / totalAlpha
    }));
    probabilities.sort((a, b) => b.probability - a.probability ||
      (a.key === OTHER_OUTCOME_KEY ? 1 : b.key === OTHER_OUTCOME_KEY ? -1 : a.key.localeCompare(b.key)));
    const winner = probabilities[0];
    const otherProbability = probabilities.find(item => item.key === OTHER_OUTCOME_KEY).probability;
    const lower95 = betaQuantile(0.05, winner.posteriorAlpha, totalAlpha - winner.posteriorAlpha);
    const probabilityAtLeast95 = 1 - regularizedIncompleteBeta(
      0.95, winner.posteriorAlpha, totalAlpha - winner.posteriorAlpha
    );
    const unexpectedCount = [...this.unexpectedOutcomes.entries()]
      .filter(([key]) => key.startsWith(contextKey + '::'))
      .reduce((sum, [, count]) => sum + count, 0);

    return {
      schema: TRANSITION_OUTCOME_SCHEMA,
      contextKey,
      support,
      hasEvidence: support > 0,
      canPredict: support > 0 && winner.key !== OTHER_OUTCOME_KEY && unexpectedCount === 0,
      priorAlpha: this.priorAlpha,
      winnerKey: winner.key,
      winnerOutcome: winner.outcome,
      winnerIsOther: winner.key === OTHER_OUTCOME_KEY,
      predictiveProbability: winner.probability,
      posteriorLower95: lower95,
      probabilityTrueOutcomeAtLeast95: probabilityAtLeast95,
      otherProbability,
      unexpectedCount,
      outcomeProbabilities: probabilities
    };
  }

  getContextCounts({ targetTile, hasKey, action }) {
    const key = transitionContextKey({ targetTile, hasKey, action });
    return Object.fromEntries(this.counts.get(key) ?? []);
  }
}
