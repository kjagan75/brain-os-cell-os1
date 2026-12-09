/**
 * E005.3.4 sequential change detectors.
 *
 * These detectors consume only observed forecast residuals. They emit a
 * challenge signal; they have no persistence or knowledge-revision interface.
 * Callers must apply evidence/provenance gates separately.
 */
function finiteUnit(value, label) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new TypeError(label + " must be a finite number in [0, 1]");
  }
  return value;
}

/** Two-of-three sequential confirmation over non-overlapping micro-windows. */
export class SequentialEvidenceAccumulator {
  #windowSize;
  #requiredEvidence;
  #history = [];
  constructor({ windowSize = 3, requiredEvidence = 2 } = {}) {
    if (!Number.isInteger(windowSize) || windowSize < 2) throw new TypeError("windowSize must be an integer >= 2");
    if (!Number.isInteger(requiredEvidence) || requiredEvidence < 2 || requiredEvidence > windowSize) {
      throw new TypeError("requiredEvidence must be between 2 and windowSize");
    }
    this.#windowSize = windowSize;
    this.#requiredEvidence = requiredEvidence;
  }
  update({ qualifies, direction = null } = {}) {
    if (typeof qualifies !== "boolean") throw new TypeError("qualifies must be boolean");
    if (qualifies && !["residual-increase", "residual-decrease"].includes(direction)) {
      throw new TypeError("a qualifying comparison requires a valid direction");
    }
    this.#history.push(qualifies ? direction : null);
    if (this.#history.length > this.#windowSize) this.#history.shift();
    const increaseEvidence = this.#history.filter(x => x === "residual-increase").length;
    const decreaseEvidence = this.#history.filter(x => x === "residual-decrease").length;
    const signalDirection = increaseEvidence >= this.#requiredEvidence ? "residual-increase"
      : decreaseEvidence >= this.#requiredEvidence ? "residual-decrease" : null;
    return Object.freeze({ observations: this.#history.length, increaseEvidence, decreaseEvidence,
      signal: signalDirection !== null, direction: signalDirection });
  }
  reset() { this.#history = []; }
  snapshot() {
    return Object.freeze({ detector: "sequential-evidence-accumulator", windowSize: this.#windowSize,
      requiredEvidence: this.#requiredEvidence, history: [...this.#history] });
  }
}

export class PageHinkleyResidualDetector {
  #delta;
  #threshold;
  #minimumObservations;
  #count = 0;
  #mean = 0;
  #cumulative = 0;
  #minimumCumulative = 0;

  constructor({ delta = 0.02, threshold = 0.8, minimumObservations = 6 } = {}) {
    this.#delta = finiteUnit(delta, "delta");
    if (typeof threshold !== "number" || !Number.isFinite(threshold) || threshold <= 0) {
      throw new TypeError("threshold must be a positive finite number");
    }
    if (!Number.isInteger(minimumObservations) || minimumObservations < 2) {
      throw new TypeError("minimumObservations must be an integer >= 2");
    }
    this.#threshold = threshold;
    this.#minimumObservations = minimumObservations;
  }

  update(residual) {
    residual = finiteUnit(residual, "residual");
    this.#count += 1;
    this.#mean += (residual - this.#mean) / this.#count;
    this.#cumulative += residual - this.#mean - this.#delta;
    this.#minimumCumulative = Math.min(this.#minimumCumulative, this.#cumulative);
    const statistic = this.#cumulative - this.#minimumCumulative;
    return Object.freeze({
      detector: "page-hinkley-residual",
      observations: this.#count,
      meanResidual: this.#mean,
      statistic,
      signal: this.#count >= this.#minimumObservations && statistic > this.#threshold
    });
  }

  reset() {
    this.#count = 0;
    this.#mean = 0;
    this.#cumulative = 0;
    this.#minimumCumulative = 0;
  }

  snapshot() {
    return Object.freeze({
      detector: "page-hinkley-residual",
      observations: this.#count,
      meanResidual: this.#mean,
      cumulative: this.#cumulative,
      minimumCumulative: this.#minimumCumulative
    });
  }
}

export class FixedWindowResidualDetector {
  #windowSize;
  #minimumDifference;
  #baseline = [];
  #recent = [];

  constructor({ windowSize = 8, minimumDifference = 0.2 } = {}) {
    if (!Number.isInteger(windowSize) || windowSize < 2) {
      throw new TypeError("windowSize must be an integer >= 2");
    }
    this.#minimumDifference = finiteUnit(minimumDifference, "minimumDifference");
    if (this.#minimumDifference === 0) throw new TypeError("minimumDifference must be greater than zero");
    this.#windowSize = windowSize;
  }

  update(residual) {
    residual = finiteUnit(residual, "residual");
    if (this.#baseline.length < this.#windowSize) {
      this.#baseline.push(residual);
      return Object.freeze({
        detector: "fixed-window-residual",
        observations: this.#baseline.length,
        baselineMean: this.#mean(this.#baseline),
        recentMean: null,
        difference: null,
        signal: false
      });
    }
    this.#recent.push(residual);
    if (this.#recent.length > this.#windowSize) this.#recent.shift();
    const baselineMean = this.#mean(this.#baseline);
    const recentMean = this.#mean(this.#recent);
    const difference = recentMean - baselineMean;
    const signal = this.#recent.length === this.#windowSize
      && Math.abs(difference) >= this.#minimumDifference;
    return Object.freeze({
      detector: "fixed-window-residual",
      observations: this.#baseline.length + this.#recent.length,
      baselineMean,
      recentMean,
      difference,
      direction: signal ? (difference > 0 ? "residual-increase" : "residual-decrease") : null,
      signal
    });
  }

  #mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  reset() {
    this.#baseline = [];
    this.#recent = [];
  }

  snapshot() {
    return Object.freeze({
      detector: "fixed-window-residual",
      baseline: [...this.#baseline],
      recent: [...this.#recent]
    });
  }
}


/**
 * Two-sided Page-Hinkley residual detector. The paired one-sided statistics
 * detect both rising forecast error and a return toward a lower-error regime.
 * The caller may reset after a signal to establish a fresh comparison regime.
 */
export class BidirectionalPageHinkleyResidualDetector {
  #increase;
  #decrease;

  constructor(options = {}) {
    this.#increase = new PageHinkleyResidualDetector(options);
    this.#decrease = new PageHinkleyResidualDetector(options);
  }

  update(residual) {
    residual = finiteUnit(residual, "residual");
    const increase = this.#increase.update(residual);
    const decrease = this.#decrease.update(1 - residual);
    const signal = increase.signal || decrease.signal;
    return Object.freeze({
      detector: "bidirectional-page-hinkley-residual",
      observations: increase.observations,
      increaseStatistic: increase.statistic,
      decreaseStatistic: decrease.statistic,
      direction: increase.signal ? "residual-increase"
        : decrease.signal ? "residual-decrease" : null,
      signal
    });
  }

  reset() {
    this.#increase.reset();
    this.#decrease.reset();
  }

  snapshot() {
    return Object.freeze({
      detector: "bidirectional-page-hinkley-residual",
      increase: this.#increase.snapshot(),
      decrease: this.#decrease.snapshot()
    });
  }
}


/**
 * Confirmed sequential residual shift detector.
 *
 * It estimates an initial stable context baseline, then evaluates non-overlapping
 * micro-windows (half of comparisonWindowSize). A challenge requires
 * confirmationsRequired of the latest three comparisons to support the same
 * direction with a material, variance-aware change.
 *
 * Re-baselining is deliberately a separate policy from challenge confirmation:
 * after either a two-of-three or three-of-three signal, the next baseline uses
 * exactly the latest two same-direction qualifying micro-windows. With the
 * default four-observation micro-window this is eight samples, even when the
 * initial baselineWindowSize is sixteen. This fixed, recent sample avoids
 * diluting the new regime with older or quiet windows; it is not the initial
 * baselineWindowSize. A five-observation transient can supply only one
 * complete micro-window.
 */
export class ConfirmedResidualShiftDetector {
  #baselineWindowSize;
  #comparisonWindowSize;
  #minimumEffect;
  #confidenceMultiplier;
  #confirmationsRequired;
  #baseline = [];
  #baselineEstablished = false;
  #recent = [];
  #confirmationSamples = [];
  #confirmations = 0;
  #observations = 0;
  #rollingWindowSize;
  #confirmationWindowSize = 3;
  #regimeSamples = [];
  #comparisonHistory = [];
  #rebaselineMicroWindowCount = 2;
  #evidence;

  constructor({
    baselineWindowSize = 16,
    comparisonWindowSize = 8,
    minimumEffect = 0.2,
    confidenceMultiplier = 1.8,
    confirmationsRequired = 2
  } = {}) {
    if (!Number.isInteger(baselineWindowSize) || baselineWindowSize < 8) {
      throw new TypeError("baselineWindowSize must be an integer >= 8");
    }
    if (!Number.isInteger(comparisonWindowSize) || comparisonWindowSize < 4 || comparisonWindowSize % 2 !== 0) {
      throw new TypeError("comparisonWindowSize must be an even integer >= 4");
    }
    this.#minimumEffect = finiteUnit(minimumEffect, "minimumEffect");
    if (this.#minimumEffect === 0) throw new TypeError("minimumEffect must be greater than zero");
    if (typeof confidenceMultiplier !== "number" || !Number.isFinite(confidenceMultiplier) || confidenceMultiplier <= 0) {
      throw new TypeError("confidenceMultiplier must be a positive finite number");
    }
    if (!Number.isInteger(confirmationsRequired) || confirmationsRequired < 2 || confirmationsRequired > 3) {
      throw new TypeError("confirmationsRequired must be an integer between 2 and 3");
    }
    this.#baselineWindowSize = baselineWindowSize;
    this.#comparisonWindowSize = comparisonWindowSize;
    this.#rollingWindowSize = comparisonWindowSize / 2;
    this.#confidenceMultiplier = confidenceMultiplier;
    this.#confirmationsRequired = confirmationsRequired;
    this.#evidence = new SequentialEvidenceAccumulator({
      windowSize: this.#confirmationWindowSize,
      requiredEvidence: confirmationsRequired
    });
  }

  #mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  #variance(values) {
    if (values.length < 2) return 0;
    const mean = this.#mean(values);
    return values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / (values.length - 1);
  }

  update(residual) {
    residual = finiteUnit(residual, "residual");
    this.#observations += 1;
    if (!this.#baselineEstablished && this.#baseline.length < this.#baselineWindowSize) {
      this.#baseline.push(residual);
      return Object.freeze({ detector: "confirmed-residual-shift", observations: this.#observations,
        phase: "baseline", baselineMean: this.#mean(this.#baseline), recentMean: null,
        difference: null, threshold: null, confirmations: 0, direction: null, signal: false });
    }
    this.#recent.push(residual);
    this.#regimeSamples.push(residual);
    if (this.#regimeSamples.length > this.#baselineWindowSize) this.#regimeSamples.shift();
    if (this.#recent.length < this.#rollingWindowSize) {
      return Object.freeze({ detector: "confirmed-residual-shift", observations: this.#observations,
        phase: "sequential-evidence", baselineMean: this.#mean(this.#baseline), recentMean: null,
        difference: null, threshold: null, evidence: this.#evidence.snapshot(),
        confirmations: 0, direction: null, signal: false });
    }
    const baselineMean = this.#mean(this.#baseline);
    const recentMean = this.#mean(this.#recent);
    const difference = recentMean - baselineMean;
    const standardError = Math.sqrt(this.#variance(this.#baseline) / this.#baseline.length
      + this.#variance(this.#recent) / this.#recent.length);
    const threshold = Math.max(this.#minimumEffect, this.#confidenceMultiplier * standardError);
    const qualifies = Math.abs(difference) >= threshold;
    const direction = qualifies ? (difference > 0 ? "residual-increase" : "residual-decrease") : null;
    const evidence = this.#evidence.update({ qualifies, direction });
    this.#comparisonHistory.push({
      direction: qualifies ? direction : null,
      samples: [...this.#recent]
    });
    if (this.#comparisonHistory.length > 3) this.#comparisonHistory.shift();
    this.#confirmations = evidence.increaseEvidence + evidence.decreaseEvidence;
    this.#confirmationSamples = this.#comparisonHistory
      .filter(item => item.direction !== null)
      .flatMap(item => item.samples);
    this.#recent = [];
    const signal = evidence.signal;
    if (signal) {
      // Re-baseline only from the two micro-windows that independently
      // supported this signal direction. The rolling regime buffer can
      // contain pre-shift observations when a change begins mid-stream.
      const supportingWindows = this.#comparisonHistory
        .filter(item => item.direction === evidence.direction)
        .slice(-this.#rebaselineMicroWindowCount);
      const confirmedSamples = supportingWindows.flatMap(item => item.samples);
      if (confirmedSamples.length < this.#rollingWindowSize * 2) {
        throw new Error(`confirmed shift is missing its ${this.#rebaselineMicroWindowCount} supporting micro-windows`);
      }
      this.#baseline = confirmedSamples;
      this.#baselineEstablished = true;
      this.#recent = [];
      this.#regimeSamples = [];
      this.#comparisonHistory = [];
      this.#confirmationSamples = [];
      this.#confirmations = 0;
      this.#evidence.reset();
    }
    return Object.freeze({ detector: "confirmed-residual-shift", observations: this.#observations,
      phase: "sequential-evidence", baselineMean, recentMean, difference, threshold, standardError,
      evidence, confirmations: evidence.increaseEvidence + evidence.decreaseEvidence,
      direction: signal ? evidence.direction : null, signal });
  }

  reset() {
    this.#baseline = [];
    this.#baselineEstablished = false;
    this.#recent = [];
    this.#confirmationSamples = [];
    this.#confirmations = 0;
    this.#observations = 0;
    this.#regimeSamples = [];
    this.#comparisonHistory = [];
    this.#evidence.reset();
  }

  snapshot() {
    return Object.freeze({
      detector: "confirmed-residual-shift",
      baselineWindowSize: this.#baselineWindowSize,
      comparisonWindowSize: this.#comparisonWindowSize,
      minimumEffect: this.#minimumEffect,
      confidenceMultiplier: this.#confidenceMultiplier,
      confirmationsRequired: this.#confirmationsRequired,
      rollingWindowSize: this.#rollingWindowSize,
      confirmationWindowSize: this.#confirmationWindowSize,
      rebaselineMicroWindowCount: this.#rebaselineMicroWindowCount,
      evidence: this.#evidence.snapshot(),
      regimeSamples: [...this.#regimeSamples],
      comparisonHistory: this.#comparisonHistory.map(item => ({ direction: item.direction, samples: [...item.samples] })),
      baseline: [...this.#baseline],
      baselineEstablished: this.#baselineEstablished,
      recent: [...this.#recent],
      confirmationSamples: [...this.#confirmationSamples],
      confirmations: this.#confirmations,
      observations: this.#observations
    });
  }
}
