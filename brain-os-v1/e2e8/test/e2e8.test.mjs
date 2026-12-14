import test from "node:test";
import assert from "node:assert/strict";
import { PRE, POST, makeRng, sampleWorld } from "../src/world.mjs";
import { CoupledCausalLearner, fitFromRows } from "../src/learner.mjs";
import { runBenchmark, runTrial } from "../src/benchmark.mjs";

test("world exposes coupled relationships and changes only B to C", () => {
  assert.equal(PRE.aToB, POST.aToB);
  assert.equal(PRE.aToC, POST.aToC);
  assert.notEqual(PRE.bToC, POST.bToC);
});

test("learner recovers coupled coefficients from observations", () => {
  const random = makeRng(12);
  const rows = Array.from({ length: 20000 }, () => sampleWorld(random, PRE));
  const learner = fitFromRows(rows);
  assert.ok(Math.abs(learner.aToB - PRE.aToB) < 0.02);
  assert.ok(Math.abs(learner.aToC - PRE.aToC) < 0.02);
  assert.ok(Math.abs(learner.bToC - PRE.bToC) < 0.02);
});

test("targeted intervention isolates the changed B to C edge", () => {
  const result = runTrial(7);
  assert.equal(result.detectedEdge, "B->C");
  assert.equal(result.probeCount, 8);
});

test("selective adaptation preserves unaffected relationships", () => {
  const result = runTrial(19);
  assert.equal(result.preservedAB, 0);
  assert.equal(result.preservedAC, 0);
  assert.ok(result.selectiveScore.cMae < result.noAdaptScore.cMae);
});

test("benchmark retains all trial evidence and acceptance gates", () => {
  const result = runBenchmark(4);
  assert.equal(result.perTrial.length, 4);
  assert.equal(Object.keys(result.acceptance).length, 5);
  assert.ok(result.perTrial.every(r => r.probeCount === 8));
});
