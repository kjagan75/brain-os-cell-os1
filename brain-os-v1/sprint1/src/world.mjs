const clamp = (v, min = -1, max = 1) => Math.max(min, Math.min(max, v));
export const ACTIONS = Object.freeze([-1, -0.5, 0, 0.5, 1]);
export function createRandom(seed = 1) {
  let state = seed >>> 0;
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
}
// Hidden state stays inside the environment; the learner sees only four sensor channels.
export function observeWorld([x, y]) { return [x + y, 2 * x - y, -x + 2 * y, x - y]; }
export function transitionWorld([x, y], action) {
  return [clamp(0.82*x + 0.12*y + 0.12*action + 0.04*x*y), clamp(0.75*y - 0.08*x + 0.16*action - 0.03*x*x)];
}
export function createEpisode(seed = 1) {
  const random = createRandom(seed);
  let hidden = [random()*1.4-0.7, random()*1.4-0.7];
  return {
    observe: () => observeWorld(hidden),
    step(action) {
      if (!ACTIONS.includes(action)) throw new RangeError("action is outside the bounded action set");
      hidden = transitionWorld(hidden, action);
      return observeWorld(hidden);
    }
  };
}
export function createBootstrapSequence({ seed = 41, steps = 260 } = {}) {
  const random = createRandom(seed);
  let hidden = [random()*1.2-0.6, random()*1.2-0.6];
  const actions = [-1, 1, 0, 0.5, -0.5, 1, -1, 0];
  const transitions = [];
  for (let i=0;i<steps;i++) {
    const observation = observeWorld(hidden), action = actions[i % actions.length];
    hidden = transitionWorld(hidden, action);
    transitions.push({ observation, action, nextObservation: observeWorld(hidden) });
  }
  return transitions;
}
