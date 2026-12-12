import { HybridNeuron } from '../../ehn-1/src/engine.mjs';

function finite(value, name) {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export class HomeostaticThresholdNeuron {
  constructor(id, options = {}) {
    this.baseThreshold = options.baseThreshold ?? 1;
    this.targetRate = options.targetRate ?? 0.1;
    this.rateDecay = options.rateDecay ?? 0.99;
    this.gain = options.gain ?? 2;
    this.minThreshold = options.minThreshold ?? 0.5;
    this.maxThreshold = options.maxThreshold ?? 3;
    this.rateEstimate = options.rateEstimate ?? 0;
    this.threshold = options.threshold ?? this.baseThreshold;

    for (const [key, value] of Object.entries({
      baseThreshold: this.baseThreshold, targetRate: this.targetRate,
      rateDecay: this.rateDecay, gain: this.gain,
      minThreshold: this.minThreshold, maxThreshold: this.maxThreshold,
      rateEstimate: this.rateEstimate, threshold: this.threshold
    })) finite(value, key);
    if (!(this.targetRate > 0 && this.targetRate < 1)) throw new RangeError('targetRate must be in (0, 1)');
    if (!(this.rateDecay >= 0 && this.rateDecay < 1)) throw new RangeError('rateDecay must be in [0, 1)');
    if (this.gain < 0) throw new RangeError('gain must be non-negative');
    if (!(this.minThreshold > 0 && this.minThreshold <= this.baseThreshold && this.baseThreshold <= this.maxThreshold)) {
      throw new RangeError('threshold bounds must satisfy 0 < min <= base <= max');
    }
    if (!(this.rateEstimate >= 0 && this.rateEstimate <= 1)) throw new RangeError('rateEstimate must be in [0, 1]');

    this.neuron = new HybridNeuron(id, {
      ...options.neuron,
      threshold: this.threshold
    });
  }

  step(inputCurrent = 0) {
    this.neuron.threshold = this.threshold;
    const spiked = this.neuron.step(inputCurrent);
    this.rateEstimate = this.rateDecay * this.rateEstimate + (1 - this.rateDecay) * Number(spiked);
    this.threshold = clamp(
      this.baseThreshold + this.gain * (this.rateEstimate - this.targetRate),
      this.minThreshold,
      this.maxThreshold
    );
    return spiked;
  }

  toJSON() {
    return {
      rule: 'ehn-3.1-homeostatic-threshold-v1',
      baseThreshold: this.baseThreshold,
      targetRate: this.targetRate,
      rateDecay: this.rateDecay,
      gain: this.gain,
      minThreshold: this.minThreshold,
      maxThreshold: this.maxThreshold,
      rateEstimate: this.rateEstimate,
      threshold: this.threshold,
      neuron: this.neuron.toJSON()
    };
  }
}
