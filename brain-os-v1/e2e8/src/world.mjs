export const PRE = Object.freeze({ aToB: 0.7, aToC: 0.2, bToC: 0.8 });
export const POST = Object.freeze({ aToB: 0.7, aToC: 0.2, bToC: -0.5 });

export function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function sampleWorld(random, regime = PRE, intervention = {}) {
  const a = intervention.a ?? (random() * 2 - 1);
  const b = intervention.b ?? (regime.aToB * a + (random() * 2 - 1));
  const c = regime.aToC * a + regime.bToC * b + (random() - 0.5) * 0.004;
  return { a, b, c };
}
