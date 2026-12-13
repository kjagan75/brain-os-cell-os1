import { normal } from "./rng.mjs";

export const WORLDS = Object.freeze(["DIRECT", "LATENT_CONFOUNDING", "HIDDEN_MEDIATION"]);
export const CONDITIONS = Object.freeze([
  { name: "MCAR_15", missingness: "mcar", rate: 0.15 },
  { name: "VALUE_DEPENDENT_15", missingness: "value-dependent", rate: 0.15 }
]);

// The learner receives only X/Y records. Hidden U/H and world labels remain inside this simulator.
// noiseScale defaults to 1, preserving all historical E2E-10 and E2E-10.2 data exactly.
export function observeEpisode(rng, world, mode, count, condition, {noiseScale=1}={}) {
  if(!(Number.isFinite(noiseScale)&&noiseScale>0)) throw new RangeError("noiseScale must be positive");
  const rows = [];
  for (let i = 0; i < count; i++) {
    const u = normal(rng);
    const ex = normal(rng) * 0.35 * noiseScale;
    const ey = normal(rng) * 0.35 * noiseScale;
    let x, y;
    if (mode === "intervention") {
      x = rng() < 0.5 ? -1 : 1;
      if (world === "DIRECT") y = 1.2 * x + ey;
      else if (world === "LATENT_CONFOUNDING") y = 1.2 * u + ey;
      else { const h = 0.8 * x + normal(rng) * 0.2 * noiseScale; y = 1.2 * h + ey; }
    } else {
      if (world === "DIRECT") { x = u + ex; y = 1.2 * x + ey; }
      else if (world === "LATENT_CONFOUNDING") { x = u + ex; y = 1.2 * u + ey; }
      else { const h = 0.8 * x + normal(rng) * 0.2 * noiseScale; y = 1.2 * h + ey; }
    }
    const missingX = condition.missingness === "mcar"
      ? rng() < condition.rate
      : rng() < condition.rate * (Math.abs(x) > 0.9 ? 1 : 0.25);
    const missingY = condition.missingness === "mcar"
      ? rng() < condition.rate
      : rng() < condition.rate * (Math.abs(y) > 1.0 ? 1 : 0.25);
    rows.push({ x: missingX ? null : x, y: missingY ? null : y,
      requestedX: mode === "intervention" ? x : undefined,
      intervention: mode === "intervention" });
  }
  return rows;
}

// The public learner-facing API cannot set or inspect hidden variables.
export function interventionApi(rng, world, xValue, count, condition) {
  return observeEpisode(rng, world, "intervention", count, condition)
    .map(row => ({ ...row, requestedX: xValue }));
}
