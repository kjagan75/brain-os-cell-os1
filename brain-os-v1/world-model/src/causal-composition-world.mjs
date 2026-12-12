import { makeRandom } from './world.mjs';

export const CAUSAL_STATE_SIZE = 4;
export const CAUSAL_ACTION_SIZE = 3;

// Fixed but undisclosed to the learner. Zero entries represent absent causal links.
export const TRUE_ACTION_EFFECTS = [
  [0.22, 0.00, -0.12],
  [0.00, 0.18, 0.10],
  [-0.15, 0.00, 0.20],
  [0.08, -0.14, 0.00]
];
const DECAY = [0.62, 0.55, 0.68, 0.60];
const clamp = (v, lo=-1, hi=1) => Math.max(lo, Math.min(hi, v));
function gaussian(rng) {
  const a = Math.max(rng(), 1e-12), b = rng();
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
}
function transition(x, u, rng, noise) {
  return x.map((value, i) => clamp(
    DECAY[i] * value + TRUE_ACTION_EFFECTS[i].reduce((sum, effect, j) => sum + effect * u[j], 0) + noise * gaussian(rng)
  ));
}
function actionForTraining(index, rng) {
  if (index % 4 === 0) return [0, 0, 0];
  const action = [0, 0, 0];
  action[Math.floor(rng() * CAUSAL_ACTION_SIZE)] = rng() < 0.5 ? -1 : 1;
  return action;
}
function actionForComposition(rng, activeCount) {
  const indices = [0, 1, 2].sort(() => rng() - 0.5).slice(0, activeCount);
  const action = [0, 0, 0];
  for (const index of indices) action[index] = rng() < 0.5 ? -1 : 1;
  return action;
}
export function generateCausalTrainingStream({ seed=1, steps=1600, noise=0.002 }={}) {
  const rng = makeRandom(seed), rows = [];
  let state = Array.from({length: CAUSAL_STATE_SIZE}, () => rng() - 0.5);
  for (let t=0; t<steps; t++) {
    const x = state.slice(), u = actionForTraining(t, rng), y = transition(x, u, rng, noise);
    rows.push({x, u, y});
    state = y;
  }
  return rows;
}
export function generateCausalCompositionStream({ seed=1001, steps=300, activeCount=2, noise=0.002 }={}) {
  if (![2, 3].includes(activeCount)) throw new Error('composition evaluation requires two or three simultaneous actions');
  const rng = makeRandom(seed), rows = [];
  let state = Array.from({length: CAUSAL_STATE_SIZE}, () => rng() - 0.5);
  for (let t=0; t<steps; t++) {
    const x = state.slice(), u = actionForComposition(rng, activeCount), y = transition(x, u, rng, noise);
    rows.push({x, u, y});
    state = y;
  }
  return rows;
}
