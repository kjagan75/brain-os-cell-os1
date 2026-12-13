function solve2(rows, yKey) {
  let aa = 0, ab = 0, bb = 0, ay = 0, by = 0;
  for (const r of rows) {
    aa += r.a * r.a; ab += r.a * r.b; bb += r.b * r.b;
    ay += r.a * r[yKey]; by += r.b * r[yKey];
  }
  const ridge = 1e-9;
  const det = (aa + ridge) * (bb + ridge) - ab * ab;
  if (Math.abs(det) < 1e-15) return [0, 0];
  return [((ay * (bb + ridge)) - by * ab) / det,
    ((by * (aa + ridge)) - ay * ab) / det];
}

export class CoupledCausalLearner {
  constructor() {
    this.bRows = [];
    this.cRows = [];
    this.aToB = 0;
    this.aToC = 0;
    this.bToC = 0;
  }

  observe(row) {
    this.bRows.push(row);
    this.cRows.push(row);
    this.aToB = this.bRows.reduce((s, r) => s + r.a * r.b, 0) /
      Math.max(1e-12, this.bRows.reduce((s, r) => s + r.a * r.a, 0));
    [this.aToC, this.bToC] = solve2(this.cRows, "c");
  }

  predictB(a) { return this.aToB * a; }
  predictC(a, b) { return this.aToC * a + this.bToC * b; }

  coefficients() {
    return { aToB: this.aToB, aToC: this.aToC, bToC: this.bToC };
  }
}

export function mae(rows, predict) {
  return rows.reduce((sum, r) => sum + Math.abs(predict(r)), 0) / rows.length;
}

export function fitFromRows(rows) {
  const learner = new CoupledCausalLearner();
  for (const row of rows) learner.observe(row);
  return learner;
}
