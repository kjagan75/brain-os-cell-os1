import test from "node:test";
import assert from "node:assert/strict";
import { CANDIDATES, EDGES_PRE, EDGES_POST, makeRng, intervenePair } from "../src/world.mjs";
import { RelationshipDiscoverer, estimatePair } from "../src/discoverer.mjs";
import { runBenchmark, runTrial } from "../src/benchmark.mjs";

test("learner receives candidates but not the hidden graph", () => {
  const learner = new RelationshipDiscoverer(4);
  assert.equal(Object.keys(learner.estimates).length, 0);
  assert.equal(CANDIDATES.length, 12);
});

test("controlled interventions isolate direct edges", () => {
  const random = makeRng(8);
  const pair = CANDIDATES.find(p => p.key === "A->B");
  const estimate = estimatePair(random, (rng, s, t, v) =>
    intervenePair(rng, EDGES_PRE, s, t, v), pair, 8);
  assert.ok(Math.abs(estimate - EDGES_PRE["A->B"]) < 0.01);
});

test("discovery finds the hidden graph without receiving it", () => {
  const random = makeRng(11);
  const learner = new RelationshipDiscoverer(11);
  while (true) {
    const pair = learner.chooseNextPair();
    if (!pair) break;
    const estimate = estimatePair(random, (rng, s, t, v) =>
      intervenePair(rng, EDGES_PRE, s, t, v), pair, 8);
    learner.observePair(pair.key, estimate);
  }
  assert.deepEqual(Object.keys(learner.graph()).sort(), Object.keys(EDGES_PRE).sort());
});

test("change localisation updates one edge and preserves the others", () => {
  const result = runTrial(9);
  assert.equal(result.detectedChangedEdge, "B->D");
  assert.equal(result.maxUnchangedEdgeDrift, 0);
});

test("benchmark retains trial evidence and passes predeclared gates", () => {
  const result = runBenchmark(20);
  assert.equal(result.perTrial.length, 20);
  assert.ok(Object.values(result.acceptance).every(Boolean));
});
