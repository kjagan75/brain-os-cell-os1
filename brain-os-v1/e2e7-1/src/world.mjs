export const CANDIDATE_CENTRES = [-1, 0, 1];
export const INTERVENTIONS = [-1, 0, 1];

export function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function response(centre, intervention) {
  return centre * (1 - intervention * intervention);
}

export function noisyResponse(centre, intervention, random, noise = 0.15) {
  return response(centre, intervention) + (random() - 0.5) * 2 * noise;
}
