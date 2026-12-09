import test from "node:test";
import assert from "node:assert/strict";
import {
  PageHinkleyResidualDetector,
  FixedWindowResidualDetector,
  BidirectionalPageHinkleyResidualDetector,
  ConfirmedResidualShiftDetector
} from "./sequential-drift-detector.mjs";

test("Page-Hinkley detector remains quiet on a stable low-residual stream", () => {
  const detector = new PageHinkleyResidualDetector({
    delta: 0.02, threshold: 0.8, minimumObservations: 6
  });
  const results = Array.from({ length: 40 }, () => detector.update(0.05));
  assert.ok(results.every(result => result.signal === false));
  assert.equal(results.at(-1).observations, 40);
});

test("Page-Hinkley detector signals sustained residual increase after warm-up", () => {
  const detector = new PageHinkleyResidualDetector({
    delta: 0.02, threshold: 0.8, minimumObservations: 6
  });
  for (let index = 0; index < 12; index += 1) detector.update(0.05);
  const results = Array.from({ length: 12 }, () => detector.update(0.9));
  assert.ok(results.some(result => result.signal));
});

test("Page-Hinkley detector reset clears accumulated evidence", () => {
  const detector = new PageHinkleyResidualDetector({ threshold: 0.2, minimumObservations: 3 });
  for (let index = 0; index < 8; index += 1) detector.update(0.95);
  detector.reset();
  assert.deepEqual(detector.snapshot(), {
    detector: "page-hinkley-residual",
    observations: 0, meanResidual: 0, cumulative: 0, minimumCumulative: 0
  });
  assert.equal(detector.update(0.05).signal, false);
});

test("fixed-window comparator requires a complete baseline and recent window", () => {
  const detector = new FixedWindowResidualDetector({ windowSize: 4, minimumDifference: 0.2 });
  for (let index = 0; index < 4; index += 1) {
    assert.equal(detector.update(0.05).signal, false);
  }
  for (let index = 0; index < 3; index += 1) {
    assert.equal(detector.update(0.9).signal, false);
  }
  assert.equal(detector.update(0.9).signal, true);
});

test("detectors reject invalid residuals and invalid configuration", () => {
  const detector = new PageHinkleyResidualDetector();
  assert.throws(() => detector.update(-0.1), /residual/);
  assert.throws(() => new PageHinkleyResidualDetector({ threshold: 0 }), /threshold/);
  assert.throws(() => new FixedWindowResidualDetector({ windowSize: 1 }), /windowSize/);
});


test("bidirectional Page-Hinkley detector detects both increased error and return to lower error", () => {
  const detector = new BidirectionalPageHinkleyResidualDetector({
    delta: 0.02, threshold: 0.8, minimumObservations: 6
  });
  for (let index = 0; index < 12; index += 1) detector.update(0.05);
  let increase = null;
  for (let index = 0; index < 12 && !increase; index += 1) {
    const result = detector.update(0.9);
    if (result.signal) increase = result;
  }
  assert.equal(increase?.direction, "residual-increase");
  detector.reset();
  for (let index = 0; index < 12; index += 1) detector.update(0.9);
  let decrease = null;
  for (let index = 0; index < 12 && !decrease; index += 1) {
    const result = detector.update(0.05);
    if (result.signal) decrease = result;
  }
  assert.equal(decrease?.direction, "residual-decrease");
});

test("fixed-window comparator detects a downward residual shift after re-baselining", () => {
  const detector = new FixedWindowResidualDetector({ windowSize: 4, minimumDifference: 0.2 });
  for (let index = 0; index < 4; index += 1) detector.update(0.05);
  let increase = null;
  for (let index = 0; index < 4 && !increase; index += 1) {
    const result = detector.update(0.9);
    if (result.signal) increase = result;
  }
  assert.equal(increase?.direction, "residual-increase");
  detector.reset();
  for (let index = 0; index < 4; index += 1) detector.update(0.9);
  let decrease = null;
  for (let index = 0; index < 4 && !decrease; index += 1) {
    const result = detector.update(0.05);
    if (result.signal) decrease = result;
  }
  assert.equal(decrease?.direction, "residual-decrease");
});


test("confirmed detector ignores stable stationary residual blocks", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const stable = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07];
  const signals = [];
  for (let index = 0; index < 8 * 12; index += 1) {
    const result = detector.update(stable[index % stable.length]);
    if (result.signal) signals.push(result);
  }
  assert.deepEqual(signals, []);
});

test("one transient high-residual block is not enough to open a drift challenge", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const baseline = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07];
  for (const value of baseline) detector.update(value);
  for (const value of [0.35, 0.42, 0.38, 0.45, 0.40]) detector.update(value);
  const recovery = [0.06, 0.11, 0.09, 0.16, 0.08];
  const results = recovery.map(value => detector.update(value));
  assert.ok(results.every(result => result.signal === false));
  assert.equal(results.at(-1).confirmations, 0);
});

test("confirmed detector detects sustained increase and later return to baseline", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const baseline = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07];
  for (const value of baseline) detector.update(value);
  const high = [0.35, 0.42, 0.38, 0.45, 0.40];
  const increase = [...high, ...high].map(value => detector.update(value)).find(result => result.signal);
  assert.equal(increase?.direction, "residual-increase");
  const low = [0.06, 0.11, 0.09, 0.16, 0.08];
  const decrease = [...low, ...low].map(value => detector.update(value)).find(result => result.signal);
  assert.equal(decrease?.direction, "residual-decrease");
});

test("confirmed detector configuration and reset are deterministic", () => {
  const detector = new ConfirmedResidualShiftDetector({
    baselineWindowSize: 8, comparisonWindowSize: 5,
    minimumEffect: 0.15, confidenceMultiplier: 1.25, confirmationsRequired: 2
  });
  for (const value of [0.05, 0.12, 0.08]) detector.update(value);
  const before = detector.snapshot();
  detector.reset();
  assert.equal(detector.snapshot().observations, 0);
  assert.deepEqual(detector.snapshot().baseline, []);
  assert.equal(before.observations, 3);
  assert.throws(() => new ConfirmedResidualShiftDetector({ confirmationsRequired: 1 }), /confirmationsRequired/);
});
