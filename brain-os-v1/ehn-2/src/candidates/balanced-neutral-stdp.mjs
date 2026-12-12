import { PlasticSynapse } from '../../../ehn-1/src/engine.mjs';

// EHN-2-only experimental rule. EHN-1 PlasticSynapse remains the frozen baseline.
export class BalancedNeutralPlasticSynapse extends PlasticSynapse {
  constructor(preId, postId, options = {}) {
    super(preId, postId, {
      ...options,
      aPlus: options.aPlus ?? 0.05,
      aMinus: options.aMinus ?? 0.05
    });
  }

  update(preSpike, postSpike) {
    this.preTrace *= this.traceDecay;
    this.postTrace *= this.traceDecay;

    if (preSpike && postSpike) {
      // A simultaneous event has no defined temporal order: retain traces, do not move weight.
      this.preTrace += 1;
      this.postTrace += 1;
    } else {
      if (preSpike) {
        this.weight -= this.aMinus * this.postTrace;
        this.preTrace += 1;
      }
      if (postSpike) {
        this.weight += this.aPlus * this.preTrace;
        this.postTrace += 1;
      }
    }

    this.weight = Math.min(this.maxWeight, Math.max(this.minWeight, this.weight));
    return this.weight;
  }
}
