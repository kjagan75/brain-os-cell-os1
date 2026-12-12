export const ACTIONS = [-1, 0, 1];

export const FEATURE_NAMES = [
  "bias", "x0", "x1", "action", "x0_sq", "x1_sq",
  "x0_x1", "x0_action", "x1_action", "action_sq"
];

export const FULL_FEATURES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
export const LINEAR_FEATURES = [0, 1, 2, 3];

export const BASE_COEFFICIENTS = [
  [0, 0.62, 0.16, 0.12, 0, 0, 0.22, 0.08, 0, 0],
  [0, 0, 0.58, 0.20, -0.18, 0, 0, 0.08, 0, 0]
];

export function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function features(state, action, indices = FULL_FEATURES) {
  const [x0, x1] = state;
  const all = [1, x0, x1, action, x0 * x0, x1 * x1, x0 * x1,
    x0 * action, x1 * action, action * action];
  return indices.map(i => all[i]);
}

export function makeWorld(seed, shifted = false) {
  const random = makeRng(seed);
  const coefficients = BASE_COEFFICIENTS.map(row => [...row]);
  if (shifted) {
    coefficients[0][6] = 0.06;
    coefficients[1][4] = -0.10;
  }
  return {
    coefficients,
    initialState: () => [random() * 2 - 1, random() * 2 - 1],
    transition(state, action) {
      const phi = features(state, action);
      return coefficients.map(row =>
        row.reduce((sum, coefficient, i) => sum + coefficient * phi[i], 0)
          + (random() - 0.5) * 0.02
      );
    }
  };
}

export function makeHeldOut(seed, count, shifted = false) {
  const world = makeWorld(seed, shifted);
  const random = makeRng(seed ^ 0x9e3779b9);
  return Array.from({ length: count }, () => {
    const state = [random() * 2 - 1, random() * 2 - 1];
    const action = ACTIONS[Math.floor(random() * ACTIONS.length)];
    return { state, action, next: world.transition(state, action) };
  });
}
