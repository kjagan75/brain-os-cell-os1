import { HybridNeuron } from '../../ehn-1/src/engine.mjs';

const RULE = 'ehn-3.3-background-selective-v0.1';

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function requireRange(value, name, min, max, inclusiveMin = true, inclusiveMax = true) {
  finite(value, name);
  if ((inclusiveMin ? value < min : value <= min) || (inclusiveMax ? value > max : value >= max)) {
    throw new RangeError(`${name} must be in ${inclusiveMin ? '[' : '('}${min}, ${max}${inclusiveMax ? ']' : ')'}`);
  }
}

export class SignalPreservingNeuron {
  constructor(id, options = {}) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('neuron id is required');
    const weights = options.weights ?? [1];
    if (!Array.isArray(weights) || weights.length < 1) throw new TypeError('weights must be a non-empty array');
    for (const [index, weight] of weights.entries()) {
      finite(weight, `weights[${index}]`);
      if (weight < 0) throw new RangeError('weights must be non-negative');
    }
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    if (!(weightSum > 0)) throw new RangeError('weights must have a positive sum');
    this.weights = weights.map((weight) => weight / weightSum);

    this.parameters = {
      iScale: options.iScale ?? 2,
      lambdaZ: options.lambdaZ ?? 0.8,
      betaT: options.betaT ?? 0.4,
      betaC: options.betaC ?? 0.4,
      tauG: options.tauG ?? 0.3,
      etaUp: options.etaUp ?? 0.02,
      etaDown: options.etaDown ?? 0.08,
      deltaH: options.deltaH ?? 0.05,
      etaLoad: options.etaLoad ?? 0.1,
      rhoRelease: options.rhoRelease ?? 0.5,
      hMax: options.hMax ?? 0.5
    };
    const p = this.parameters;
    requireRange(p.iScale, 'iScale', 0, Number.MAX_VALUE, false);
    requireRange(p.lambdaZ, 'lambdaZ', 0, 1, true, false);
    requireRange(p.betaT, 'betaT', 0, 1);
    requireRange(p.betaC, 'betaC', 0, 1);
    if (p.betaT + p.betaC > 1) throw new RangeError('betaT + betaC must be <= 1');
    requireRange(p.tauG, 'tauG', 0, 1, false, false);
    requireRange(p.etaUp, 'etaUp', 0, 1, false, false);
    requireRange(p.etaDown, 'etaDown', 0, 1, false, false);
    if (p.etaDown <= p.etaUp) throw new RangeError('etaDown must be greater than etaUp');
    requireRange(p.deltaH, 'deltaH', 0, Number.MAX_VALUE);
    requireRange(p.etaLoad, 'etaLoad', 0, Number.MAX_VALUE, false);
    requireRange(p.rhoRelease, 'rhoRelease', 0, 1, true, false);
    requireRange(p.hMax, 'hMax', 0, Number.MAX_VALUE, false);

    this.background = options.background ?? 0.1;
    this.recoveryLoad = options.recoveryLoad ?? 0;
    requireRange(this.background, 'background', 0, 1);
    requireRange(this.recoveryLoad, 'recoveryLoad', 0, p.hMax);

    this.traces = options.traces ? [...options.traces] : this.weights.map(() => 0);
    if (this.traces.length !== this.weights.length) throw new RangeError('traces length must match weights length');
    this.traces.forEach((value, index) => requireRange(value, `traces[${index}]`, 0, 1));

    this.neuron = new HybridNeuron(id, options.neuron ?? {});
    this.lastMetrics = null;
  }

  step(inputActivities) {
    if (!Array.isArray(inputActivities) || inputActivities.length !== this.weights.length) {
      throw new TypeError(`inputActivities must be an array of ${this.weights.length} values`);
    }
    inputActivities.forEach((value, index) => requireRange(value, `inputActivities[${index}]`, 0, 1));

    const activity = inputActivities.reduce((sum, value, index) => sum + this.weights[index] * value, 0);
    const temporalEvidence = this.traces.reduce((sum, value, index) => sum + this.weights[index] * value, 0);
    let corroboration = 0;
    if (this.traces.length >= 2) {
      const total = this.traces.reduce((sum, value) => sum + value, 0);
      const strongest = Math.max(...this.traces);
      corroboration = clamp((total - strongest) / (this.traces.length - 1), 0, 1);
    }
    const signalGate = clamp(
      this.parameters.betaT * temporalEvidence + this.parameters.betaC * corroboration,
      0, 1
    );

    const compensatedActivity = Math.max(
      0,
      activity - (1 - signalGate) * (this.background + this.recoveryLoad)
    );
    const effectiveCurrent = this.parameters.iScale * compensatedActivity;
    const spiked = this.neuron.step(effectiveCurrent);

    const nextTraces = inputActivities.map((value, index) =>
      this.parameters.lambdaZ * this.traces[index] + (1 - this.parameters.lambdaZ) * value
    );

    let nextBackground = this.background;
    if (signalGate < this.parameters.tauG) {
      nextBackground = clamp(
        this.background
          + this.parameters.etaUp * Math.max(0, activity - this.background)
          - this.parameters.etaDown * Math.max(0, this.background - activity),
        0, 1
      );
    }

    const excessUncorroborated = (1 - signalGate) * Math.max(
      0, activity - this.background - this.parameters.deltaH
    );
    const nextRecoveryLoad = excessUncorroborated > 0
      ? Math.min(this.parameters.hMax, this.recoveryLoad + this.parameters.etaLoad * excessUncorroborated)
      : this.parameters.rhoRelease * this.recoveryLoad;

    this.lastMetrics = {
      activity,
      temporalEvidence,
      corroboration,
      signalGate,
      compensatedActivity,
      effectiveCurrent,
      background: this.background,
      recoveryLoad: this.recoveryLoad,
      spike: spiked
    };
    this.traces = nextTraces;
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
      neuron: this.neuron.toJSON()
    };
  }

  static fromJSON(snapshot) {
    if (!snapshot || snapshot.rule !== RULE || !snapshot.neuron?.id) {
      throw new TypeError('invalid EHN-3.3 snapshot');
    }
    return new SignalPreservingNeuron(snapshot.neuron.id, {
      ...snapshot.parameters,
      weights: snapshot.weights,
      background: snapshot.background,
      recoveryLoad: snapshot.recoveryLoad,
      traces: snapshot.traces,
      neuron: snapshot.neuron
    });
  }
}
