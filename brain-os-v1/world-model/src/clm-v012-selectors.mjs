import { candidateFeatures } from './representation-discovery.mjs';

const BASE_COUNT = 11;
const FEATURE_COUNT = 64;
const REGULARIZED_FEATURE_COUNT = FEATURE_COUNT - 1;
const DEFAULT_RIDGE = 1e-8;
const DEFAULT_MAX_FEATURES = 16;
const DEFAULT_COEFFICIENT_TOLERANCE = 1e-8;
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const finite = values => values.every(Number.isFinite);
const cloneStats = stats => ({
  n: stats.n, gram: stats.gram.map(row => row.slice()),
  cross: stats.cross.slice(), y2: stats.y2
});

function assertRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('rows must be a non-empty array');
  for (const row of rows) {
    if (!row || !Array.isArray(row.x) || row.x.length !== 8 ||
        !Array.isArray(row.action) || row.action.length !== 2 ||
        !Number.isFinite(row.y)) throw new Error('invalid CLM observation row');
  }
}

function addFeatureObservation(stats, x, action, y) {
  if (!Number.isFinite(y)) throw new Error('outcome must be finite');
  const features = candidateFeatures(x, action);
  stats.n++;
  stats.y2 += y * y;
  for (let i = 0; i < FEATURE_COUNT; i++) {
    stats.cross[i] += features[i] * y;
    for (let j = 0; j <= i; j++) {
      stats.gram[i][j] += features[i] * features[j];
      if (i !== j) stats.gram[j][i] = stats.gram[i][j];
    }
  }
}

export function buildSufficientStatistics(rows) {
  assertRows(rows);
  const stats = {
    n: 0,
    gram: Array.from({ length: FEATURE_COUNT }, () => Array(FEATURE_COUNT).fill(0)),
    cross: Array(FEATURE_COUNT).fill(0),
    y2: 0
  };
  for (const row of rows) addFeatureObservation(stats, row.x, row.action, row.y);
  return stats;
}

function choleskySolve(matrix, vector, tolerance = 1e-12) {
  const n = vector.length;
  if (matrix.length !== n || matrix.some(row => row.length !== n)) throw new Error('matrix dimension mismatch');
  const lower = Array.from({ length: n }, () => Array(n).fill(0));
  let minPivot = Infinity, maxPivot = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let value = matrix[i][j];
      for (let k = 0; k < j; k++) value -= lower[i][k] * lower[j][k];
      if (i === j) {
        if (!Number.isFinite(value) || value <= tolerance) {
          throw new Error(`non-positive or unresolved Cholesky pivot at ${i}: ${value}`);
        }
        lower[i][j] = Math.sqrt(value);
        minPivot = Math.min(minPivot, value);
        maxPivot = Math.max(maxPivot, value);
      } else {
        lower[i][j] = value / lower[j][j];
      }
    }
  }
  const z = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let value = vector[i];
    for (let j = 0; j < i; j++) value -= lower[i][j] * z[j];
    z[i] = value / lower[i][i];
  }
  const solution = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let value = z[i];
    for (let j = i + 1; j < n; j++) value -= lower[j][i] * solution[j];
    solution[i] = value / lower[i][i];
  }
  if (!finite(solution)) throw new Error('non-finite Cholesky solution');
  return { solution, pivotRatio: maxPivot / minPivot };
}

function regularizedSystem(stats, indices, ridge) {
  return indices.map(i => indices.map(j => stats.gram[i][j] + (i === j ? ridge : 0)));
}

export function conditionalGain(stats, selected, candidate, ridge = DEFAULT_RIDGE) {
  if (!Number.isInteger(candidate) || candidate < 0 || candidate >= FEATURE_COUNT) throw new Error('candidate index out of range');
  if (selected.includes(candidate)) return { gain: 0, conditionalEnergy: 0, pivotRatio: 1 };
  const matrix = regularizedSystem(stats, selected, ridge);
  const crossSelected = selected.map(i => stats.cross[i]);
  let residualCorrelation = stats.cross[candidate];
  let explainedEnergy = 0, pivotRatio = 1;
  if (selected.length) {
    const candidateCross = selected.map(i => stats.gram[candidate][i]);
    const solvedCross = choleskySolve(matrix, crossSelected);
    const solvedCandidate = choleskySolve(matrix, candidateCross);
    residualCorrelation -= dot(candidateCross, solvedCross.solution);
    explainedEnergy = dot(candidateCross, solvedCandidate.solution);
    pivotRatio = Math.max(solvedCross.pivotRatio, solvedCandidate.pivotRatio);
  }
  const conditionalEnergy = stats.gram[candidate][candidate] + ridge - explainedEnergy;
  const scale = Math.max(1, stats.gram[candidate][candidate] + ridge);
  if (!Number.isFinite(conditionalEnergy) || conditionalEnergy <= 1e-12 * scale) {
    return { gain: 0, conditionalEnergy, pivotRatio, rejected: true };
  }
  const gain = residualCorrelation * residualCorrelation / conditionalEnergy;
  if (!Number.isFinite(gain)) throw new Error('non-finite conditional gain');
  return { gain, conditionalEnergy, pivotRatio, rejected: false };
}

function fitRidgeSubset(stats, indices, ridge) {
  const solved = choleskySolve(regularizedSystem(stats, indices, ridge), indices.map(i => stats.cross[i]));
  const weights = solved.solution;
  // Minimum of SSE + ridge*||w||^2 is y'y - c'w.
  const regularizedLoss = Math.max(0, stats.y2 - dot(indices.map(i => stats.cross[i]), weights));
  return { weights, regularizedLoss, pivotRatio: solved.pivotRatio };
}

function fitConditionalFromStats(stats, options) {
  const { kappa, ridge, maxFeatures } = options;
  const selected = Array.from({ length: BASE_COUNT }, (_, i) => i);
  let fit = fitRidgeSubset(stats, selected, ridge);
  const rejectedCandidates = [], accepted = [];
  let maxPivotRatio = fit.pivotRatio;
  const complexityCost = kappa * Math.log(Math.max(2, stats.n));
  while (selected.length < maxFeatures) {
    let bestIndex = -1, bestGain = -Infinity, bestDiagnostics = null;
    for (let candidate = BASE_COUNT; candidate < FEATURE_COUNT; candidate++) {
      if (selected.includes(candidate)) continue;
      const diagnostics = conditionalGain(stats, selected, candidate, ridge);
      maxPivotRatio = Math.max(maxPivotRatio, diagnostics.pivotRatio ?? 1);
      if (diagnostics.rejected) {
        rejectedCandidates.push({ feature: candidate, conditionalEnergy: diagnostics.conditionalEnergy });
        continue;
      }
      if (diagnostics.gain > bestGain) {
        bestGain = diagnostics.gain;
        bestIndex = candidate;
        bestDiagnostics = diagnostics;
      }
    }
    if (bestIndex < 0 || bestGain <= complexityCost) break;
    selected.push(bestIndex);
    accepted.push({ feature: bestIndex, gain: bestGain, conditionalEnergy: bestDiagnostics.conditionalEnergy });
    fit = fitRidgeSubset(stats, selected, ridge);
    maxPivotRatio = Math.max(maxPivotRatio, fit.pivotRatio);
  }
  const model = {
    method: 'conditional-forward-v012', selected, weights: fit.weights,
    ridge, kappa, maxFeatures, n: stats.n,
    regularizedLoss: fit.regularizedLoss / stats.n,
    accepted, rejectedCandidates, maxPivotRatio, stats,
    predict(x, action) {
      const features = candidateFeatures(x, action);
      return dot(this.selected.map(i => features[i]), this.weights);
    },
    observe(x, action, y) {
      const prediction = this.predict(x, action);
      addFeatureObservation(this.stats, x, action, y);
      const refreshed = fitConditionalFromStats(this.stats, options);
      Object.assign(this, refreshed);
      return { prediction, error: y - prediction };
    },
    toJSON() {
      return { version: 1, method: this.method, options: { kappa: this.kappa, ridge: this.ridge, maxFeatures: this.maxFeatures }, stats: cloneStats(this.stats) };
    }
  };
  return model;
}

export function fitConditionalForward(rows, { kappa = 1, ridge = DEFAULT_RIDGE, maxFeatures = DEFAULT_MAX_FEATURES } = {}) {
  assertRows(rows);
  if (!(kappa > 0) || !(ridge > 0) || !Number.isInteger(maxFeatures) || maxFeatures < BASE_COUNT || maxFeatures > FEATURE_COUNT) {
    throw new Error('invalid conditional-forward configuration');
  }
  return fitConditionalFromStats(buildSufficientStatistics(rows), { kappa, ridge, maxFeatures });
}

export function standardizeTrainingRows(rows) {
  assertRows(rows);
  const matrices = rows.map(row => candidateFeatures(row.x, row.action).slice(1));
  const means = Array(REGULARIZED_FEATURE_COUNT).fill(0);
  const scales = Array(REGULARIZED_FEATURE_COUNT).fill(0);
  for (const values of matrices) for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) means[j] += values[j] / rows.length;
  for (const values of matrices) for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) scales[j] += (values[j] - means[j]) ** 2 / rows.length;
  for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) scales[j] = Math.sqrt(scales[j]);
  const activeColumns = scales.map(scale => scale > 1e-12);
  for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) if (!activeColumns[j]) scales[j] = 1;
  return { means, scales, activeColumns };
}

function standardizedFeatures(x, action, standardization) {
  const raw = candidateFeatures(x, action).slice(1);
  return raw.map((value, j) => standardization.activeColumns[j] ? (value - standardization.means[j]) / standardization.scales[j] : 0);
}

function buildElasticStats(rows, standardization) {
  const stats = {
    n: 0,
    gram: Array.from({ length: REGULARIZED_FEATURE_COUNT }, () => Array(REGULARIZED_FEATURE_COUNT).fill(0)),
    cross: Array(REGULARIZED_FEATURE_COUNT).fill(0),
    sumX: Array(REGULARIZED_FEATURE_COUNT).fill(0),
    ySum: 0,
    y2: 0
  };
  for (const row of rows) addElasticObservation(stats, standardizedFeatures(row.x, row.action, standardization), row.y);
  return stats;
}

function addElasticObservation(stats, x, y) {
  stats.n++;
  stats.ySum += y;
  stats.y2 += y * y;
  for (let i = 0; i < REGULARIZED_FEATURE_COUNT; i++) {
    stats.sumX[i] += x[i];
    stats.cross[i] += x[i] * y;
    for (let j = 0; j <= i; j++) {
      stats.gram[i][j] += x[i] * x[j];
      if (i !== j) stats.gram[j][i] = stats.gram[i][j];
    }
  }
}

function centeredElasticStats(stats) {
  const n = stats.n, yMean = stats.ySum / n;
  const gram = Array.from({ length: REGULARIZED_FEATURE_COUNT }, () => Array(REGULARIZED_FEATURE_COUNT).fill(0));
  const cross = Array(REGULARIZED_FEATURE_COUNT).fill(0);
  for (let i = 0; i < REGULARIZED_FEATURE_COUNT; i++) {
    cross[i] = stats.cross[i] - stats.sumX[i] * yMean;
    for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) {
      gram[i][j] = stats.gram[i][j] - stats.sumX[i] * stats.sumX[j] / n;
    }
  }
  return { n, yMean, gram, cross };
}

const softThreshold = (value, threshold) => Math.sign(value) * Math.max(0, Math.abs(value) - threshold);

function elasticNetObjective(centered, beta, alpha, rho) {
  const { n, gram, cross } = centered;
  let quadratic = 0;
  for (let i = 0; i < beta.length; i++) {
    quadratic += beta[i] * cross[i];
    for (let j = 0; j < beta.length; j++) quadratic -= 0.5 * beta[i] * gram[i][j] * beta[j];
  }
  const residualSse = Math.max(0, centered.y2 - 2 * dot(beta, cross) +
    beta.reduce((sum, value, i) => sum + value * dot(gram[i], beta), 0));
  return residualSse / (2 * n) +
    alpha * rho * beta.reduce((sum, value) => sum + Math.abs(value), 0) +
    0.5 * alpha * (1 - rho) * beta.reduce((sum, value) => sum + value * value, 0);
}

function elasticNetKktResidual(centered, beta, alpha, rho, activeColumns) {
  const l1 = alpha * rho, l2 = alpha * (1 - rho);
  let maximum = 0;
  for (let j = 0; j < beta.length; j++) {
    if (!activeColumns[j]) continue;
    let gradient = -centered.cross[j];
    for (let k = 0; k < beta.length; k++) gradient += centered.gram[j][k] * beta[k];
    gradient = gradient / centered.n + l2 * beta[j];
    const violation = Math.abs(beta[j]) > 1e-10
      ? Math.abs(gradient + l1 * Math.sign(beta[j]))
      : Math.max(0, Math.abs(gradient) - l1);
    maximum = Math.max(maximum, violation);
  }
  return maximum;
}

function fitElasticFromStats(stats, standardization, options) {
  const {
    alpha, rho, tolerance, maxIterations, coefficientTolerance,
    kktTolerance = 1e-7, initialCoefficients = null,
    warmStartFromAlphaIndex = null
  } = options;
  const centered = centeredElasticStats(stats);
  centered.y2 = stats.y2 - stats.ySum * stats.ySum / stats.n;
  const beta = initialCoefficients == null
    ? Array(REGULARIZED_FEATURE_COUNT).fill(0)
    : initialCoefficients.slice();
  if (beta.length !== REGULARIZED_FEATURE_COUNT || !finite(beta)) {
    throw new Error('elastic-net warm start must contain 63 finite coefficients');
  }
  const l1 = alpha * rho, l2 = alpha * (1 - rho);
  let iterations = 0, converged = false, maximumChange = Infinity, kktResidual = Infinity;
  for (; iterations < maxIterations; iterations++) {
    maximumChange = 0;
    for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) {
      if (!standardization.activeColumns[j]) { beta[j] = 0; continue; }
      const old = beta[j];
      let partial = centered.cross[j];
      for (let k = 0; k < REGULARIZED_FEATURE_COUNT; k++) if (k !== j) partial -= centered.gram[j][k] * beta[k];
      partial /= centered.n;
      const next = softThreshold(partial, l1) / (centered.gram[j][j] / centered.n + l2);
      const change = next - old;
      if (change !== 0) {
        beta[j] = next;
        maximumChange = Math.max(maximumChange, Math.abs(change));
      }
    }
    kktResidual = elasticNetKktResidual(centered, beta, alpha, rho, standardization.activeColumns);
    if (maximumChange <= tolerance && kktResidual <= kktTolerance) {
      converged = true;
      iterations++;
      break;
    }
  }
  if (!finite(beta)) throw new Error('elastic-net produced non-finite coefficients');
  const objective = elasticNetObjective(centered, beta, alpha, rho);
  if (!Number.isFinite(objective) || !Number.isFinite(kktResidual)) {
    throw new Error('elastic-net produced non-finite objective or KKT diagnostics');
  }
  if (!converged) {
    const error = new Error(
      `elastic-net did not converge: iterations=${iterations}, rho=${rho}, alpha=${alpha}, maxChange=${maximumChange}, kktResidual=${kktResidual}, kktTolerance=${kktTolerance}`
    );
    error.diagnostics = {
      iterations, rho, alpha, maxChange: maximumChange, kktResidual, kktTolerance,
      objective, activeCount: beta.filter((value, index) => standardization.activeColumns[index] && Math.abs(value) > coefficientTolerance).length,
      warmStarted: initialCoefficients != null, warmStartFromAlphaIndex
    };
    throw error;
  }
  const coefficients = beta.map((value, j) => value / standardization.scales[j]);
  const intercept = centered.yMean - dot(standardization.means, coefficients);
  const activeNonlinear = beta.map((value, j) => Math.abs(value) > coefficientTolerance && j + 1 >= BASE_COUNT ? j + 1 : -1)
    .filter(index => index >= BASE_COUNT);
  const selected = [...Array(BASE_COUNT).keys(), ...activeNonlinear];
  const modelOptions = { alpha, rho, tolerance, maxIterations, coefficientTolerance, kktTolerance };
  return {
    method: 'elastic-net-v013', ...modelOptions,
    n: stats.n,
    intercept, coefficients, standardizedCoefficients: beta, selected,
    selectedNonlinear: activeNonlinear, iterations, converged,
    maximumCoefficientChange: maximumChange, kktResidual, objective,
    warmStarted: initialCoefficients != null, warmStartFromAlphaIndex,
    standardization, stats,
    predict(x, action) {
      return this.intercept + dot(candidateFeatures(x, action).slice(1), this.coefficients);
    },
    observe(x, action, y) {
      const prediction = this.predict(x, action);
      addElasticObservation(this.stats, standardizedFeatures(x, action, this.standardization), y);
      const refreshed = fitElasticFromStats(this.stats, this.standardization, {
        ...modelOptions, initialCoefficients: this.standardizedCoefficients
      });
      Object.assign(this, refreshed);
      return { prediction, error: y - prediction };
    },
    toJSON() {
      return {
        version: 1, method: this.method,
        options: modelOptions,
        standardization: this.standardization,
        stats: { n: this.stats.n, gram: this.stats.gram.map(row => row.slice()), cross: this.stats.cross.slice(), sumX: this.stats.sumX.slice(), ySum: this.stats.ySum, y2: this.stats.y2 }
      };
    }
  };
}

export function elasticNetAlphaMax(rows, rho) {
  assertRows(rows);
  if (!(rho > 0 && rho <= 1)) throw new Error('rho must be in (0, 1]');
  const standardization = standardizeTrainingRows(rows);
  const stats = buildElasticStats(rows, standardization);
  const centered = centeredElasticStats(stats);
  let maximum = 0;
  for (let j = 0; j < REGULARIZED_FEATURE_COUNT; j++) if (standardization.activeColumns[j]) {
    maximum = Math.max(maximum, Math.abs(centered.cross[j] / rows.length));
  }
  return maximum / rho;
}

export function elasticNetAlphaGrid(alphaMax, count = 20) {
  if (!(alphaMax > 0) || !Number.isInteger(count) || count < 2) throw new Error('invalid alpha grid inputs');
  return Array.from({ length: count }, (_, i) => alphaMax * Math.pow(1e-3, i / (count - 1)));
}

export function fitElasticNet(rows, {
  alpha, rho = 0.75, tolerance = 1e-8, kktTolerance = 1e-7, maxIterations = 20000,
  coefficientTolerance = DEFAULT_COEFFICIENT_TOLERANCE, initialCoefficients = null,
  warmStartFromAlphaIndex = null
} = {}) {
  assertRows(rows);
  if (!(alpha > 0) || !(rho > 0 && rho <= 1) || !(tolerance > 0) ||
      !Number.isInteger(maxIterations) || maxIterations < 1 || !(coefficientTolerance > 0)) {
    throw new Error('invalid elastic-net configuration');
  }
  const standardization = standardizeTrainingRows(rows);
  const stats = buildElasticStats(rows, standardization);
  return fitElasticFromStats(stats, standardization, {
    alpha, rho, tolerance, kktTolerance, maxIterations, coefficientTolerance,
    initialCoefficients, warmStartFromAlphaIndex
  });
}

export function restoreClmV012Model(value) {
  if (value?.version !== 1 || !value.options || !value.stats) throw new Error('invalid persisted CLM v0.1.2 model');
  if (value.method === 'conditional-forward-v012') {
    const stats = cloneStats(value.stats);
    if (!Number.isInteger(stats.n) || stats.n < 1 || stats.gram.length !== FEATURE_COUNT || stats.cross.length !== FEATURE_COUNT) {
      throw new Error('invalid conditional-forward sufficient statistics');
    }
    return fitConditionalFromStats(stats, value.options);
  }
  if (value.method === 'elastic-net-v012' || value.method === 'elastic-net-v013') {
    const stats = {
      n: value.stats.n, gram: value.stats.gram.map(row => row.slice()),
      cross: value.stats.cross.slice(), sumX: value.stats.sumX.slice(),
      ySum: value.stats.ySum, y2: value.stats.y2
    };
    const standardization = value.standardization;
    if (!Number.isInteger(stats.n) || stats.n < 1 || stats.gram.length !== REGULARIZED_FEATURE_COUNT ||
        stats.cross.length !== REGULARIZED_FEATURE_COUNT || !standardization ||
        standardization.means.length !== REGULARIZED_FEATURE_COUNT || standardization.scales.length !== REGULARIZED_FEATURE_COUNT) {
      throw new Error('invalid elastic-net sufficient statistics');
    }
    return fitElasticFromStats(stats, standardization, value.options);
  }
  throw new Error('unknown CLM v0.1.2 model method');
}
