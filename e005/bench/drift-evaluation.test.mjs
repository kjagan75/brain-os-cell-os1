import test from "node:test";
import assert from "node:assert/strict";
import {
  scoreDetectionSignals, pageHinkleySignals, fixedWindowSignals
} from "./drift-evaluation.mjs";

test("change-point scoring pairs signals once and reports delay and false challenges", () => {
  const result = scoreDetectionSignals([
    { index: 4, direction: "residual-increase" },
    { index: 33, direction: "residual-increase" },
    { index: 50, direction: "residual-decrease" },
    { index: 59, direction: "residual-increase" }
  ], [30, 45]);
  assert.equal(result.detectionRecall, 1);
  assert.deepEqual(result.detections.map(item => item.delay), [3, 5]);
  assert.equal(result.meanDetectionDelay, 4);
  assert.equal(result.falseChallengeCount, 2);
});

test("no-change scenarios count every detector signal as a false challenge", () => {
  const result = scoreDetectionSignals([{ index: 12 }, { index: 20 }], []);
  assert.equal(result.detectionRecall, null);
  assert.equal(result.falseChallengeEpisode, true);
  assert.equal(result.falseChallengeCount, 2);
});

test("Page-Hinkley scorer reads only persisted detector update signals", () => {
  const trace = [
    { type: "drift-detector", kind: "update", signal: false, observationIndex: 1 },
    { type: "drift-detector", kind: "reset", observationIndex: 2 },
    { type: "drift-detector", kind: "update", signal: true, observationIndex: 3, result: { direction: "residual-increase" } }
  ];
  assert.deepEqual(pageHinkleySignals(trace), [{ index: 3, direction: "residual-increase" }]);
});

test("fixed-window comparator respects reset boundaries and re-baselines after signals", () => {
  const trace = [];
  let index = 0;
  for (let count = 0; count < 8; count += 1) trace.push({ type: "drift-detector", kind: "update", residual: 0.05, observationIndex: index++ });
  for (let count = 0; count < 8; count += 1) trace.push({ type: "drift-detector", kind: "update", residual: 0.9, observationIndex: index++ });
  trace.push({ type: "drift-detector", kind: "reset", observationIndex: index++ });
  for (let count = 0; count < 8; count += 1) trace.push({ type: "drift-detector", kind: "update", residual: 0.9, observationIndex: index++ });
  for (let count = 0; count < 8; count += 1) trace.push({ type: "drift-detector", kind: "update", residual: 0.05, observationIndex: index++ });
  const signals = fixedWindowSignals(trace, { windowSize: 4, minimumDifference: 0.2 });
  assert.equal(signals.length, 2);
  assert.deepEqual(signals.map(item => item.direction), ["residual-increase", "residual-decrease"]);
});
