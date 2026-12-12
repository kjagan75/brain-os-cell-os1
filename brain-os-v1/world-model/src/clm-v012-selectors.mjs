import { candidateFeatures } from './representation-discovery.mjs';

const BASE_COUNT = 11;
const FEATURE_COUNT = 64;
const DEFAULT_RIDGE = 1e-8;
const DEFAULT_MAX_FEATURES = 16;
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const finite = (values) => values.every(Number.isFinite);

function assertRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('rows must be a non-empty array');
  for (const row of rows) {
    if (!row || !Array.isArray(row.x) || row.x.length !== 8 ||
        !Array.isArray(row.action) || row.action.length !== 2 ||
        !Number.isFinite(row.y)) throw new Error('invalid CLM observation row');
  }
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

export function buildSufficientStatistics(rows) {
  assertRows(rows);
  const gram = Array.from({ length: FEATURE_COUNT }, () => Array(FEATURE_COUNT).fill(0));
  const cross = Array(FEATURE_COUNT).fill(0);
  let y2 = 0;
  for (const row of rows) {
    const features = candidateFeatures(row.x, row.action);
    y2 += row.y * row.y;
    for (let i = 0; i < FEATURE_COUNT; i++) {
      cross[i] += features[i] * row.y;
      for (let j = 0; j <= i; j++) {
        gram[i][j] += features[i] * features[j];
        if (i !== j) gram[j][i] = gram[i][j];
      }
    }
  }
  return { n: rows.length, gram, cross, y2 };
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
  let explainedEnergy = 0;
  let pivotRatio = 1;
  if (selected.length) {
    const solvedCross = choleskySolve(matrix, crossSelected);
    const candidateCross = selected.map(i => stats.gram[candidate][i]);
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
  const system = regularizedSystem(stats, indices, ridge);
  const solved = choleskySolve(system, indices.map(i => stats.cross[i]));
  const weights = solved.solution;
  // Minimum value of SSE + ridge * ||w||^2 is y'y - c'w.
  const regularizedLoss = Math.max(0, stats.y2 - dot(indices.map(i => stats.cross[i]), weights));
  return { weights, regularizedLoss, pivotRatio: solved.pivotRatio };
}

export function fitConditionalForward(rows, { kappa = 1, ridge = DEFAULT_RIDGE, maxFeatures = DEFAULT_MAX_FEATURES } = {}) {
  assertRows(rows);
  if (!(kappa > 0) || !(ridge > 0) || !Number.isInteger(maxFeatures) || maxFeatures < BASE_COUNT || maxFeatures > FEATURE_COUNT) {
    throw new Error('invalid conditional-forward configuration');
  }
  const stats = buildSufficientStatistics(rows);
  const selected = Array.from({ length: BASE_COUNT }, (_, i) => i);
  let fit = fitRidgeSubset(stats, selected, ridge);
  const rejectedCandidates = [];
  const accepted = [];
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
  const weightsByFeature = Array(FEATURE_COUNT).fill(0);
  selected.forEach((feature, i) => { weightsByFeature[feature] = fit.weights[i]; });
  const model = {
    method: 'conditional-forward-v012',
    selected,
    weights: fit.weights,
    ridge,
    kappa,
    n: stats.n,
    regularizedLoss: fit.regularizedLoss / stats.n,
    accepted,
    rejectedCandidates,
    maxPivotRatio,
    predict(x, action) {
      const features = candidateFeatures(x, action);
      return dot(selected.map(i => features[i]), this.weights);
    }
  };
  return model;
}

export function standardizeTrainingRows(rows) {
  assertRows(rows);
  const matrices = rows.map(row => candidateFeatures(row.x, row.action).slice(1));
  const means = Array(63).fill(0), scales = Array(63).fill(0);
  for (const values of matrices) for (let j = 0; j < 63; j++) means[j] += values[j] / rows.length;
  for (const values of matrices) for (let j = 0; j < 63; j++) scales[j] += (values[j] - means[j]) ** 2 / rows.length;
  for (let j = 0; j < 63; j++) scales[j] = Math.sqrt(scales[j]);
  const activeColumns = scales.map(scale => scale > 1e-12);
  for (let j = 0; j < 63; j++) if (!activeColumns[j]) scales[j] = 1;
  return { means, scales, activeColumns };
}

const softThreshold = (value, threshold) => Math.sign(value) * Math.max(0, Math.abs(value) - threshold);

export function elasticNetAlphaMax(rows, rho) {
  assertRows(rows);
  if (!(rho > 0 && rho <= 1)) throw new Error('rho must be in (0, 1]');
  const standardization = standardizeTrainingRows(rows);
  const yMean = rows.reduce((sum, row) => sum + row.y, 0) / rows.length;
  let maximum = 0;
  for (let j = 0; j < 63; j++) {
    if (!standardization.activeColumns[j]) continue;
    let correlation = 0;
    for (let i = 0; i < rows.length; i++) {
      const raw = candidateFeatures(rows[i].x, rows[i].action)[j + 1];
      correlation += ((raw - standardization.means[j]) / standardization.scales[j]) * (rows[i].y - yMean);
    }
    maximum = Math.max(maximum, Math.abs(correlation / rows.length));
  }
  return maximum / rho;
}

export function fitElasticNet(rows, { alpha, rho = 0.75, tolerance = 1e-8, maxIterations = 20000 } = {}) {
  assertRows(rows);
  if (!(alpha > 0) || !(rho > 0 && rho <= 1) || !(tolerance > 0) ||
      !Number.isInteger(maxIterations) || maxIterations < 1) throw new Error('invalid elastic-net configuration');
  const n = rows.length;
  const standardization = standardizeTrainingRows(rows);
  const x = rows.map(row => candidateFeatures(row.x, row.action).slice(1).map((value, j) =>
    standardization.activeColumns[j] ? (value - standardization.means[j]) / standardization.scales[j] : 0));
  const yMean = rows.reduce((sum, row) => sum + row.y, 0) / n;
  const y = rows.map(row => row.y - yMean);
  const beta = Array(63).fill(0);
  const residual = y.slice();
  const norms = Array(63).fill(0);
  for (let j = 0; j < 63; j++) for (let i = 0; i < n; i++) norms[j] += x[i][j] * x[i][j] / n;
  const l1 = alpha * rho, l2 = alpha * (1 - rho);
  let iterations = 0, converged = false;
  for (; iterations < maxIterations; iterations++) {
    let maximumChange = 0;
    for (let j = 0; j < 63; j++) {
      if (!standardization.activeColumns[j]) continue;
      const old = beta[j];
      let partial = 0;
      for (let i = 0; i < n; i++) partial += x[i][j] * (residual[i] + x[i][j] * old) / n;
      const next = softThreshold(partial, l1) / (norms[j] + l2);
      const change = next - old;
      if (change !== 0) {
        beta[j] = next;
        for (let i = 0; i < n; i++) residual[i] -= x[i][j] * change;
        maximumChange = Math.max(maximumChange, Math.abs(change));
      }
    }
    if (maximumChange <= tolerance) { converged = true; iterations++; break; }
  }
  if (!converged) throw new Error(`elastic-net did not converge within ${maxIterations} iterations`);
  if (!finite(beta) || !finite(residual)) throw new Error('elastic-net produced non-finite values');
  const coefficients = beta.map((value, j) => value / standardization.scales[j]);
  const intercept = yMean - dot(standardization.means, coefficients);
  const activeNonlinear = coefficients.map((value, j) => Math.abs(value) > 1e-8 ? j + 1 : -1)
    .filter(index => index >= BASE_COUNT);
  // The representation budget counts the eleven mandatory base terms plus active nonlinear terms.
  const selected = [...Array(BASE_COUNT).keys(), ...activeNonlinear];
  const model = {
    method: 'elastic-net-v012', alpha, rho, intercept, coefficients, selected,
    selectedNonlinear: activeNonlinear, iterations, converged, standardization,
    predict(xValues, action) {
      const features = candidateFeatures(xValues, action).slice(1);
      return this.intercept + dot(features, this.coefficients);
    }
  };
  return model;
}

export function elasticNetAlphaGrid(alphaMax, count = 20) {
  if (!(alphaMax > 0) || !Number.isInteger(count) || count < 2) throw new Error('invalid alpha grid inputs');
  return Array.from({ length: count }, (_, i) => alphaMax * Math.pow(1e-3, i / (count - 1)));
}
