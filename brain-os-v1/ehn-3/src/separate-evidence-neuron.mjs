import { HybridNeuron } from '../../ehn-1/src/engine.mjs';

const RULE = 'ehn-3.3.1-separate-evidence-v0.1';

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function range(value, name, min, max, minInclusive = true, maxInclusive = true) {
  finite(value, name);
  if ((minInclusive ? value < min : value <= min) || (maxInclusive ? value > max : value >= max)) {
    throw new RangeError(`${name} is outside its permitted range`);
  }
}

export class SeparateEvidenceNeuron {
  constructor(id, options = {}) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('neuron id is required');
    const weights = options.weights ?? [1];
    if (!Array.isArray(weights) || weights.length < 1) throw new TypeError('weights must be a non-empty array');
    weights.forEach((v, i) => range(v, `weights[${i}]`, 0, Number.MAX_VALUE));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    if (!(totalWeight > 0)) throw new RangeError('weights must have a positive sum');
    this.weights = weights.map((v) => v / totalWeight);

    this.parameters = {
      iScale: options.iScale ?? 2,
      lambdaZ: options.lambdaZ ?? 0.8,
      thetaSLow: options.thetaSLow ?? 0.05,
      thetaSHigh: options.thetaSHigh ?? 0.35,
      thetaP: options.thetaP ?? 0.15,
      pMin: options.pMin ?? 0.25,
      lambdaR: options.lambdaR ?? 0.7,
      rMin: options.rMin ?? 0.12,
      lambdaK: options.lambdaK ?? 0.9,
      epsilon: options.epsilon ?? 1e-9,
      tauG: options.tauG ?? 0.3,
      etaUp: options.etaUp ?? 0.02,
      etaDown: options.etaDown ?? 0.08,
      deltaH: options.deltaH ?? 0.05,
      etaLoad: options.etaLoad ?? 0.1,
      rhoRelease: options.rhoRelease ?? 0.5,
      hMax: options.hMax ?? 0.5
    };
    const p = this.parameters;
    range(p.iScale, 'iScale', 0, Number.MAX_VALUE, false);
    for (const key of ['lambdaZ', 'lambdaR', 'lambdaK']) range(p[key], key, 0, 1, true, false);
    range(p.thetaSLow, 'thetaSLow', 0, 1);
    range(p.thetaSHigh, 'thetaSHigh', 0, 1, false);
    if (p.thetaSHigh <= p.thetaSLow) throw new RangeError('thetaSHigh must exceed thetaSLow');
    range(p.thetaP, 'thetaP', 0, 1);
    range(p.pMin, 'pMin', 0, 1, false);
    range(p.rMin, 'rMin', 0, Number.MAX_VALUE, false);
    range(p.epsilon, 'epsilon', 0, Number.MAX_VALUE, false);
    range(p.tauG, 'tauG', 0, 1, false, false);
    range(p.etaUp, 'etaUp', 0, 1, false, false);
    range(p.etaDown, 'etaDown', 0, 1, false, false);
    if (p.etaDown <= p.etaUp) throw new RangeError('etaDown must exceed etaUp');
    range(p.deltaH, 'deltaH', 0, Number.MAX_VALUE);
    range(p.etaLoad, 'etaLoad', 0, Number.MAX_VALUE, false);
    range(p.rhoRelease, 'rhoRelease', 0, 1, true, false);
    range(p.hMax, 'hMax', 0, Number.MAX_VALUE, false);

    this.background = options.background ?? 0.1;
    this.recoveryLoad = options.recoveryLoad ?? 0;
    range(this.background, 'background', 0, 1);
    range(this.recoveryLoad, 'recoveryLoad', 0, p.hMax);
    this.traces = options.traces ? [...options.traces] : this.weights.map(() => 0);
    this.previousInputs = options.previousInputs ? [...options.previousInputs] : this.weights.map(() => 0);
    if (this.traces.length !== this.weights.length || this.previousInputs.length !== this.weights.length) {
      throw new RangeError('per-channel state length must match weights length');
    }
    this.traces.forEach((v, i) => range(v, `traces[${i}]`, 0, 1));
    this.previousInputs.forEach((v, i) => range(v, `previousInputs[${i}]`, 0, 1));
    this.temporalTrace = options.temporalTrace ?? 0;
    this.commonModeTrace = options.commonModeTrace ?? 0;
    range(this.temporalTrace, 'temporalTrace', 0, 1);
    range(this.commonModeTrace, 'commonModeTrace', 0, 1);
    this.neuron = new HybridNeuron(id, options.neuron ?? {});
    this.lastMetrics = null;
  }

  step(inputActivities) {
    if (!Array.isArray(inputActivities) || inputActivities.length !== this.weights.length) {
      throw new TypeError(`inputActivities must contain exactly ${this.weights.length} values`);
    }
    inputActivities.forEach((v, i) => range(v, `inputActivities[${i}]`, 0, 1));
    const n = inputActivities.length;
    const activity = inputActivities.reduce((sum, v, i) => sum + this.weights[i] * v, 0);

    let strongest = 0;
    let traceSum = 0;
    let participants = 0;
    let onsetSum = 0;
    for (let i = 0; i < n; i += 1) {
      const z = this.traces[i];
      traceSum += z;
      if (z > strongest) strongest = z;
      if (z >= this.parameters.thetaP) participants += 1;
      onsetSum += Math.max(0, inputActivities[i] - this.previousInputs[i]);
    }
    const singleScore = clamp(
      (strongest - this.parameters.thetaSLow) /
      (this.parameters.thetaSHigh - this.parameters.thetaSLow), 0, 1
    );
    const multiMean = n >= 2 ? clamp((traceSum - strongest) / (n - 1), 0, 1) : 0;
    const participation = participants / n;
    const multiScore = multiMean * clamp(participation / this.parameters.pMin, 0, 1);

    const onset = onsetSum / n;
    const temporalScore = clamp(this.temporalTrace / this.parameters.rMin, 0, 1);

    const mean = inputActivities.reduce((sum, v) => sum + v, 0) / n;
    const meanDeviation = inputActivities.reduce((sum, v) => sum + Math.abs(v - mean), 0) / n;
    const commonModeInstant = clamp(mean / (mean + meanDeviation + this.parameters.epsilon), 0, 1);
    const commonModeScore = this.commonModeTrace;

    const signalGate = 1 - (1 - singleScore) * (1 - multiScore) * (1 - temporalScore);
    const compensatedActivity = Math.max(
      0, activity - (1 - signalGate) * (this.background + this.recoveryLoad)
    );
    const effectiveCurrent = this.parameters.iScale * compensatedActivity;
    const spiked = this.neuron.step(effectiveCurrent);

    const nextTraces = inputActivities.map((v, i) =>
      this.parameters.lambdaZ * this.traces[i] + (1 - this.parameters.lambdaZ) * v
    );
    const nextTemporalTrace = this.parameters.lambdaR * this.temporalTrace
      + (1 - this.parameters.lambdaR) * onset;
    const nextCommonModeTrace = this.parameters.lambdaK * this.commonModeTrace
      + (1 - this.parameters.lambdaK) * commonModeInstant;

    let nextBackground = this.background;
    if (signalGate < this.parameters.tauG) {
      nextBackground = clamp(
        this.background
          + this.parameters.etaUp * Math.max(0, activity - this.background)
          - this.parameters.etaDown * Math.max(0, this.background - activity),
        0, 1
      );
    }
    const excess = (1 - signalGate) * Math.max(
      0, activity - this.background - this.parameters.deltaH
    );
    const nextRecoveryLoad = excess > 0
      ? Math.min(this.parameters.hMax, this.recoveryLoad + this.parameters.etaLoad * excess)
      : this.parameters.rhoRelease * this.recoveryLoad;

    this.lastMetrics = {
      activity,
      singleEvidence: singleScore,
      multiEvidence: multiScore,
      temporalEvidence: temporalScore,
      temporalOnset: onset,
      commonModeInstant,
      commonModeEvidence: commonModeScore,
      signalGate,
      compensatedActivity,
      effectiveCurrent,
      background: this.background,
      recoveryLoad: this.recoveryLoad,
      spike: spiked
    };
    this.traces = nextTraces;
    this.previousInputs = [...inputActivities];
    this.temporalTrace = nextTemporalTrace;
    this.commonModeTrace = nextCommonModeTrace;
    this.background = nextBackground;
    this.recoveryLoad = nextRecoveryLoad;
    return spiked;
  }

  toJSON() {
    return {
      rule: RULE,
      weights: [...this.weights],
      parameters: { ...this.parameters },
      background: this.background,
      recoveryLoad: this.recoveryLoad,
      traces: [...this.traces],
      previousInputs: [...this.previousInputs],
      temporalTrace: this.temporalTrace,
      commonModeTrace: this.commonModeTrace,
      neuron: this.neuron.toJSON()
    };
  }

  static fromJSON(snapshot) {
    if (!snapshot || snapshot.rule !== RULE || !snapshot.neuron?.id) {
      throw new TypeError('invalid EHN-3.3.1 snapshot');
    }
    return new SeparateEvidenceNeuron(snapshot.neuron.id, {
      ...snapshot.parameters,
      weights: snapshot.weights,
      background: snapshot.background,
      recoveryLoad: snapshot.recoveryLoad,
      traces: snapshot.traces,
      previousInputs: snapshot.previousInputs,
      temporalTrace: snapshot.temporalTrace,
      commonModeTrace: snapshot.commonModeTrace,
      neuron: snapshot.neuron
    });
  }
}
