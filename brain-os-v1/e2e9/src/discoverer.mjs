import { CANDIDATES } from "./world.mjs";

export class RelationshipDiscoverer {
  constructor(seed = 1, threshold = 0.08) {
    this.seed = seed >>> 0;
    this.threshold = threshold;
    this.estimates = {};
    this.uncertainty = Object.fromEntries(CANDIDATES.map(p => [p.key, 1]));
    this.tested = new Set();
  }

  chooseNextPair() {
    const remaining = CANDIDATES.filter(p => !this.tested.has(p.key));
    if (!remaining.length) return null;
    const max = Math.max(...remaining.map(p => this.uncertainty[p.key]));
    const tied = remaining.filter(p => this.uncertainty[p.key] === max);
    // Seeded deterministic tie-break: no hidden graph information is used.
    const index = this.seed % tied.length;
    return tied[index];
  }

  observePair(key, estimate, uncertainty = 0.01) {
    this.estimates[key] = estimate;
    this.uncertainty[key] = uncertainty;
    this.tested.add(key);
  }

  graph() {
    return Object.fromEntries(Object.entries(this.estimates)
      .filter(([, coefficient]) => Math.abs(coefficient) >= this.threshold));
  }
}

export function estimatePair(random, world, pair, repeats = 8) {
  let total = 0;
  for (let i = 0; i < repeats; i++) {
    const minus = world(random, pair.source, pair.target, -1);
    const plus = world(random, pair.source, pair.target, 1);
    total += (plus - minus) / 2;
  }
  return total / repeats;
}
