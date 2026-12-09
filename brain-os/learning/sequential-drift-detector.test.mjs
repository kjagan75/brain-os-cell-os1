import test from "node:test";
import assert from "node:assert/strict";
import {
  PageHinkleyResidualDetector,
  FixedWindowResidualDetector,
  BidirectionalPageHinkleyResidualDetector,
  ConfirmedResidualShiftDetector,
  SequentialEvidenceAccumulator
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


test("sequential evidence accumulator requires two consistent comparisons out of three", () => {
  const accumulator = new SequentialEvidenceAccumulator();
  accumulator.update({ qualifies: true, direction: "residual-increase" });
  const result = accumulator.update({ qualifies: true, direction: "residual-increase" });
  assert.equal(result.signal, true);
  assert.equal(result.direction, "residual-increase");
  accumulator.reset();
  assert.deepEqual(accumulator.snapshot().history, []);
});

test("confirmed detector rejects a five-observation transient and confirms sustained shift within eight", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const baseline = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07, 0.09, 0.11, 0.06, 0.13, 0.08, 0.10, 0.06, 0.12];
  for (const value of baseline) detector.update(value);
  for (const value of [0.35, 0.42, 0.38, 0.45, 0.40]) {
    assert.equal(detector.update(value).signal, false);
  }
  detector.reset();
  for (const value of baseline) detector.update(value);
  const sustained = [0.35, 0.42, 0.38, 0.45, 0.40, 0.37, 0.44, 0.39];
  let signalIndex = -1;
  for (let index = 0; index < sustained.length; index += 1) {
    if (detector.update(sustained[index]).signal) { signalIndex = index; break; }
  }
  assert.equal(signalIndex, 7, "two complete four-observation windows should confirm at observation eight");
});

test("confirmed detector ignores stable stationary residual blocks", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const stable = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07];
  const signals = [];
  for (let index = 0; index < 12 * 12; index += 1) {
    const result = detector.update(stable[index % stable.length]);
    if (result.signal) signals.push(result);
  }
  assert.deepEqual(signals, []);
});

test("one transient high-residual block is not enough to open a drift challenge", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const baseline = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07];
  for (const value of [...baseline, ...baseline.slice(0, 4)]) detector.update(value);
  for (const value of [0.35, 0.42, 0.38, 0.45, 0.40]) detector.update(value);
  detector.reset(); // rejected/transient evidence interrupts the detector window
  const results = [...baseline, ...baseline.slice(0, 4)].map(value => detector.update(value));
  assert.ok(results.every(result => result.signal === false));
});

test("confirmed detector detects sustained increase and later return to baseline", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const baseline = [0.05, 0.12, 0.08, 0.18, 0.10, 0.04, 0.14, 0.07, 0.09, 0.11, 0.06, 0.13, 0.08, 0.10, 0.06, 0.12];
  for (const value of baseline) detector.update(value);
  const high = [0.35, 0.42, 0.38, 0.45, 0.40, 0.37, 0.44, 0.39];
  const increase = high.map(value => detector.update(value)).find(result => result.signal);
  assert.equal(increase?.direction, "residual-increase");
  const low = [0.06, 0.11, 0.09, 0.16, 0.08, 0.12, 0.07, 0.10];
  const decrease = low.map(value => detector.update(value)).find(result => result.signal);
  assert.equal(decrease?.direction, "residual-decrease");
});

test("confirmed detector excludes pre-shift comparison windows from the next baseline", () => {
  const detector = new ConfirmedResidualShiftDetector({
    baselineWindowSize: 16, comparisonWindowSize: 8,
    minimumEffect: 0.2, confidenceMultiplier: 1.8
  });
  const baseline = Array(16).fill(0.1);
  const preShiftQuietWindow = Array(4).fill(0.1);
  const high = Array(8).fill(0.36);
  const low = Array(8).fill(0.1);
  for (const value of baseline) detector.update(value);
  for (const value of preShiftQuietWindow) detector.update(value);
  const increaseResults = high.map(value => detector.update(value));
  assert.equal(increaseResults.at(-1).signal, true);
  assert.equal(increaseResults.at(-1).direction, "residual-increase");
  assert.deepEqual(detector.snapshot().baseline, high,
    "only the two supporting high-regime micro-windows may become the new baseline");
  const decreaseResults = low.map(value => detector.update(value));
  assert.equal(decreaseResults.at(-1).signal, true,
    "the uncontaminated high-regime baseline must permit a later downward-shift challenge");
  assert.equal(decreaseResults.at(-1).direction, "residual-decrease");
});

test("confirmed detector configuration and reset are deterministic", () => {
  const detector = new ConfirmedResidualShiftDetector({
    baselineWindowSize: 12, comparisonWindowSize: 8,
    minimumEffect: 0.2, confidenceMultiplier: 2.35, confirmationsRequired: 2
  });
  for (const value of [0.05, 0.12, 0.08]) detector.update(value);
  const before = detector.snapshot();
  detector.reset();
  assert.equal(detector.snapshot().observations, 0);
  assert.deepEqual(detector.snapshot().baseline, []);
  assert.equal(before.observations, 3);
  assert.throws(() => new ConfirmedResidualShiftDetector({ confirmationsRequired: 1 }), /confirmationsRequired/);
  assert.throws(() => new ConfirmedResidualShiftDetector({ comparisonWindowSize: 7 }), /comparisonWindowSize/);
});


test("fixed-seed calibration bounds stationary false alerts and retains moderate-shift sensitivity", () => {
  const nextRandom = seed => {
    let state = seed >>> 0;
    return () => {
      state = (1664525 * state + 1013904223) >>> 0;
      return state / 4294967296;
    };
  };
  const run = (seed, shifted) => {
    const random = nextRandom(seed);
    const detector = new ConfirmedResidualShiftDetector();
    for (let index = 0; index < 60; index += 1) {
      const highResidualProbability = shifted && index >= 30 ? 0.65 : 0.1;
      const residual = random() < highResidualProbability ? 0.9 : 0.1;
      if (detector.update(residual).signal) return true;
    }
    return false;
  };
  let stationaryAlerts = 0;
  let moderateShiftDetections = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    if (run(seed, false)) stationaryAlerts += 1;
    if (run(seed, true)) moderateShiftDetections += 1;
  }
  assert.ok(stationaryAlerts <= 10, "stationary false-alert rate must remain <=5%");
  assert.ok(moderateShiftDetections >= 180, "moderate-shift detection recall must remain >=90%");
});


test("comparisonWindowSize controls the effective non-overlapping micro-window size", () => {
  const detector = new ConfirmedResidualShiftDetector({
    baselineWindowSize: 12,
    comparisonWindowSize: 6,
    confirmationsRequired: 3
  });
  for (const value of Array(12).fill(0.1)) detector.update(value);
  const snapshot = detector.snapshot();
  assert.equal(snapshot.comparisonWindowSize, 6);
  assert.equal(snapshot.rollingWindowSize, 3);
  assert.equal(snapshot.confirmationWindowSize, 3);
  assert.equal(snapshot.confirmationsRequired, 3);
  assert.equal(snapshot.evidence.requiredEvidence, 3);
  const results = [];
  for (const value of Array(9).fill(0.36)) results.push(detector.update(value));
  assert.equal(results.at(-1).signal, true);
  assert.equal(results.at(-1).direction, "residual-increase");
});

test("borderline sustained shift below the material-effect floor does not confirm", () => {
  const detector = new ConfirmedResidualShiftDetector();
  for (const value of Array(16).fill(0.1)) detector.update(value);
  const results = [];
  for (const value of Array(20).fill(0.289)) results.push(detector.update(value));
  assert.ok(results.every(result => result.signal === false));
  assert.equal(detector.snapshot().baselineEstablished, false);
});

test("two qualifying same-direction windows separated by one quiet window confirm", () => {
  const detector = new ConfirmedResidualShiftDetector();
  for (const value of Array(16).fill(0.1)) detector.update(value);
  const stream = [
    ...Array(4).fill(0.36),
    ...Array(4).fill(0.1),
    ...Array(4).fill(0.36)
  ];
  const results = stream.map(value => detector.update(value));
  assert.equal(results.at(-1).signal, true);
  assert.equal(results.at(-1).direction, "residual-increase");
  assert.deepEqual(detector.snapshot().baseline, [...Array(4).fill(0.36), ...Array(4).fill(0.36)]);
});

test("three-of-three confirmation re-baselines from exactly the latest two supporting windows", () => {
  const detector = new ConfirmedResidualShiftDetector({
    baselineWindowSize: 16,
    comparisonWindowSize: 8,
    confirmationsRequired: 3
  });
  for (const value of Array(16).fill(0.1)) detector.update(value);

  const stream = [
    ...Array(4).fill(0.34),
    ...Array(4).fill(0.36),
    ...Array(4).fill(0.38)
  ];
  const results = stream.map(value => detector.update(value));
  assert.equal(results.at(-1).signal, true);
  assert.equal(results.at(-1).evidence.increaseEvidence, 3);

  const snapshot = detector.snapshot();
  assert.equal(snapshot.baselineWindowSize, 16);
  assert.equal(snapshot.confirmationsRequired, 3);
  assert.equal(snapshot.rebaselineMicroWindowCount, 2);
  assert.equal(snapshot.baseline.length, 8);
  assert.deepEqual(snapshot.baseline, [
    ...Array(4).fill(0.36),
    ...Array(4).fill(0.38)
  ]);
});

test("seed-58018 boundary pattern remains unresolved and does not invent a return challenge", () => {
  const detector = new ConfirmedResidualShiftDetector();
  const baseline = Array(16).fill(0.137555);
  for (const value of baseline) detector.update(value);
  const highWindowMeans = [0.3274, 0.3553, 0.3232, 0.3037, 0.3814];
  const stream = highWindowMeans.flatMap(mean => Array(4).fill(mean));
  stream.push(...Array(8).fill(0.137555));
  const results = stream.map(value => detector.update(value));
  assert.ok(results.every(result => result.signal === false));
  const snapshot = detector.snapshot();
  assert.equal(snapshot.baselineEstablished, false);
  assert.deepEqual(snapshot.baseline, baseline);
  assert.equal(snapshot.observations, 16 + stream.length);
});

test("snapshot and reset expose the effective detector state", () => {
  const detector = new ConfirmedResidualShiftDetector({
    baselineWindowSize: 12,
    comparisonWindowSize: 6,
    confirmationsRequired: 3
  });
  for (const value of Array(12).fill(0.1)) detector.update(value);
  for (const value of Array(6).fill(0.36)) detector.update(value);
  const before = detector.snapshot();
  assert.equal(before.observations, 18);
  assert.equal(before.rollingWindowSize, 3);
  assert.equal(before.evidence.requiredEvidence, 3);
  assert.equal(before.confirmations, 2);
  detector.reset();
  const after = detector.snapshot();
  assert.equal(after.observations, 0);
  assert.equal(after.rollingWindowSize, 3);
  assert.equal(after.confirmationsRequired, 3);
  assert.deepEqual(after.baseline, []);
  assert.deepEqual(after.recent, []);
  assert.deepEqual(after.evidence.history, []);
});
