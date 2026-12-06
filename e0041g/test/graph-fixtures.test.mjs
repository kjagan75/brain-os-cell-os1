import test from "node:test";
import assert from "node:assert/strict";
import { makeGraphDataset } from "../benchmark/graph-fixtures.mjs";

test("sparse and dense fixtures are deterministic and report exact degree/type counts", () => {
  for (const [density, degree] of [["sparse", 3], ["dense", 8]]) {
    const first = makeGraphDataset({ size: 100, density, seed: 41001, prefix: "fixture_" });
    const second = makeGraphDataset({ size: 100, density, seed: 41001, prefix: "fixture_" });
    assert.deepEqual(first, second);
    assert.equal(first.nodes.length, 100);
    assert.equal(first.edges.length, 100 * degree);
    assert.deepEqual(first.metadata.degreeDistribution, { min: degree, max: degree, mean: degree });
    assert.equal(Object.values(first.metadata.edgeTypeCounts).reduce((a, b) => a + b, 0), first.edges.length);
    assert.equal(new Set(first.edges.map(edge => edge.from + "|" + edge.to + "|" + edge.kind)).size, first.edges.length);
    assert.ok(first.edges.every(edge => edge.from !== edge.to));
  }
});

test("graph fixture rejects invalid size, density and seed", () => {
  assert.throws(() => makeGraphDataset({ size: 9 }), /size/);
  assert.throws(() => makeGraphDataset({ size: 20, density: "medium" }), /density/);
  assert.throws(() => makeGraphDataset({ size: 20, seed: -1 }), /seed/);
});
