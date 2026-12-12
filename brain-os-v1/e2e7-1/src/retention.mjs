function identity(n, scale) {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => i === j ? scale : 0));
}

function dot(a, b) {
  return a.reduce((sum, value, i) => sum + value * b[i], 0);
}

export function polynomialFeatures(x) {
  return [1, x, x * x];
}

export class OnlinePolynomialModel {
  constructor() {
    this.weights = [0, 0, 0];
    this.covariance = identity(3, 100);
    this.noise = 0.0004;
  }

  predict(x) {
    return dot(this.weights, polynomialFeatures(x));
  }

  observe(x, y) {
    const phi = polynomialFeatures(x);
    const pPhi = this.covariance.map(row => dot(row, phi));
    const denominator = this.noise + dot(phi, pPhi);
    const gain = pPhi.map(value => value / denominator);
    const error = y - this.predict(x);
    this.weights = this.weights.map((w, i) => w + gain[i] * error);
    this.covariance = this.covariance.map((row, i) =>
      row.map((value, j) => value - gain[i] * pPhi[j]));
  }
}

export function stableMechanism(x) {
  return 0.2 + 0.4 * x + 0.7 * x * x;
}

export function oldChangingMechanism(x) {
  return -0.1 + 0.2 * x - 0.3 * x * x;
}

export function newChangingMechanism(x) {
  return 0.5 - 0.35 * x + 0.55 * x * x;
}

export function meanMae(model, rows, output) {
  return rows.reduce((sum, row) => sum + Math.abs(model.predict(row.x) - output(row.x)), 0) / rows.length;
}

export function runRetentionTrial(seed, adaptBudget = 30) {
  let state = seed >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const stableWarm = new OnlinePolynomialModel();
  const changedWarm = new OnlinePolynomialModel();
  for (let i = 0; i < 100; i++) {
    const x = random() * 2 - 1;
    stableWarm.observe(x, stableMechanism(x));
    changedWarm.observe(x, oldChangingMechanism(x));
  }

  const selectiveStable = stableWarm;
  const selectiveChanged = new OnlinePolynomialModel();
  const globalStable = new OnlinePolynomialModel();
  const globalChanged = new OnlinePolynomialModel();

  for (let i = 0; i < adaptBudget; i++) {
    const x = random() * 2 - 1;
    const stableY = stableMechanism(x) + (random() - 0.5) * 0.06;
    const changedY = newChangingMechanism(x) + (random() - 0.5) * 0.06;
    selectiveChanged.observe(x, changedY);
    globalStable.observe(x, stableY);
    globalChanged.observe(x, changedY);
  }

  const heldOut = Array.from({ length: 100 }, (_, i) => ({ x: -1 + 2 * (i + 0.5) / 100 }));
  return {
    selectiveStableMae: meanMae(selectiveStable, heldOut, stableMechanism),
    globalStableMae: meanMae(globalStable, heldOut, stableMechanism),
    selectiveChangedMae: meanMae(selectiveChanged, heldOut, newChangingMechanism),
    globalChangedMae: meanMae(globalChanged, heldOut, newChangingMechanism)
  };
}
