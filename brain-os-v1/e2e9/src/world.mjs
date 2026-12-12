export const NODES = Object.freeze(["A", "B", "C", "D"]);
export const EDGES_PRE = Object.freeze({
  "A->B": 0.65,
  "A->C": 0.40,
  "B->D": 0.70,
  "C->D": -0.55
});
export const EDGES_POST = Object.freeze({
  ...EDGES_PRE,
  "B->D": -0.45
});
export const CANDIDATES = Object.freeze(
  NODES.flatMap(source => NODES.filter(target => target !== source)
    .map(target => ({ source, target, key: source + "->" + target })))
);

export function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function intervenePair(random, edges, source, target, value) {
  const x = Object.fromEntries(NODES.map(n => [n, 0]));
  x[source] = value;
  const noise = () => (random() - 0.5) * 0.002;
  // Structural equations in topological order; all non-target nodes are clamped.
  const a = source === "A" ? value : 0;
  const b = source === "B" ? value : (target === "B" ? (edges["A->B"] ?? 0) * a + noise() : 0);
  const c = source === "C" ? value : (target === "C" ? (edges["A->C"] ?? 0) * a + noise() : 0);
  let d = source === "D" ? value : 0;
  if (target === "D") d = (edges["B->D"] ?? 0) * b + (edges["C->D"] ?? 0) * c + noise();
  const values = { A: a, B: b, C: c, D: d };
  // The target's structural equation includes only direct parent inputs.
  if (target === "A") values.A = noise();
  if (target === "B") values.B = (edges["A->B"] ?? 0) * (source === "A" ? value : 0) + noise();
  if (target === "C") values.C = (edges["A->C"] ?? 0) * (source === "A" ? value : 0) + noise();
  if (target === "D") values.D = (edges["B->D"] ?? 0) * (source === "B" ? value : 0) +
    (edges["C->D"] ?? 0) * (source === "C" ? value : 0) + noise();
  return values[target];
}
