import { FixedWindowResidualDetector } from "../../brain-os/learning/sequential-drift-detector.mjs";

function indexOfChangePoint(value) {
  const index = typeof value === "number" ? value : value?.index;
  if (!Number.isInteger(index) || index < 0) throw new TypeError("change points must have non-negative integer indices");
  return index;
}

/** Pair each hidden change point with the first unused detector signal in its interval. */
export function scoreDetectionSignals(signals, changePoints = []) {
  if (!Array.isArray(signals) || !Array.isArray(changePoints)) {
    throw new TypeError("signals and changePoints must be arrays");
  }
  const ordered = signals.map(signal => {
    if (!Number.isInteger(signal?.index) || signal.index < 0) throw new TypeError("signal index must be a non-negative integer");
    return { index: signal.index, direction: signal.direction ?? null };
  }).sort((a, b) => a.index - b.index);
  const points = changePoints.map(indexOfChangePoint).sort((a, b) => a - b);
  const used = new Set();
  const detections = points.map((changePoint, pointIndex) => {
    const nextPoint = points[pointIndex + 1] ?? Infinity;
    const signalIndex = ordered.findIndex((signal, index) =>
      !used.has(index) && signal.index >= changePoint && signal.index < nextPoint
    );
    if (signalIndex < 0) return { changePoint, detected: false, detectionIndex: null, delay: null, direction: null };
    used.add(signalIndex);
    const signal = ordered[signalIndex];
    return {
      changePoint, detected: true, detectionIndex: signal.index,
      delay: signal.index - changePoint, direction: signal.direction
    };
  });
  const falseSignals = ordered.filter((_, index) => !used.has(index));
  const detected = detections.filter(item => item.detected);
  return {
    changePointCount: points.length,
    detectedChangeCount: detected.length,
    detectionRecall: points.length === 0 ? null : detected.length / points.length,
    meanDetectionDelay: detected.length === 0 ? null
      : detected.reduce((sum, item) => sum + item.delay, 0) / detected.length,
    falseChallengeCount: falseSignals.length,
    falseChallengeEpisode: falseSignals.length > 0,
    detections,
    falseSignals: structuredClone(falseSignals)
  };
}

export function pageHinkleySignals(trace) {
  if (!Array.isArray(trace)) throw new TypeError("trace must be an array");
  return trace.filter(item => item.type === "drift-detector" && item.kind === "update" && item.signal)
    .map(item => ({ index: item.observationIndex, direction: item.result?.direction ?? null }));
}

/** Run the fixed-window comparator over the exact accepted residual stream.
 * Rejected-evidence reset events interrupt its window; every signal re-baselines it.
 */
export function fixedWindowSignals(trace, options = {}) {
  if (!Array.isArray(trace)) throw new TypeError("trace must be an array");
  const detector = new FixedWindowResidualDetector(options);
  const signals = [];
  for (const item of trace) {
    if (item.type !== "drift-detector") continue;
    if (item.kind === "reset") {
      detector.reset();
      continue;
    }
    if (item.kind !== "update") continue;
    const result = detector.update(item.residual);
    if (result.signal) {
      signals.push({ index: item.observationIndex, direction: result.direction });
      detector.reset();
    }
  }
  return signals;
}
