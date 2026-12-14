class BasePolicy {
  constructor(episode) {
    this.episodeId = episode.episodeId;
    this.initialBeliefs = { ...episode.initialBeliefs };
    this.revisions = [];
  }

  initialBelief(context) {
    return this.initialBeliefs[context] ?? 0.5;
  }

  recordRevision(context, before, after, observation) {
    if ((before >= 0.5) !== (after >= 0.5)) {
      this.revisions.push({ index: observation.index, context, before, after });
    }
  }
}

export class NoUpdatePolicy extends BasePolicy {
  predict(context) { return this.initialBelief(context); }
  observe() {}
}

export class NaiveOverwritePolicy extends BasePolicy {
  constructor(episode) {
    super(episode);
    this.beliefs = { ...episode.initialBeliefs };
  }

  predict(context) {
    return this.beliefs[context] ?? 0.5;
  }

  observe(observation) {
    const context = observation.context;
    const before = this.predict(context);
    const after = observation.value ? 1 : 0;
    this.beliefs[context] = after;
    this.recordRevision(context, before, after, observation);
  }
}

export class MajorityRecencyPolicy extends BasePolicy {
  constructor(episode, { window = 7, priorWeight = 3 } = {}) {
    super(episode);
    if (!Number.isInteger(window) || window < 1) throw new Error("window must be a positive integer");
    if (!Number.isInteger(priorWeight) || priorWeight < 1) throw new Error("priorWeight must be a positive integer");
    this.window = window;
    this.priorWeight = priorWeight;
    this.valuesByContext = new Map();
  }

  predict(context) {
    const values = this.valuesByContext.get(context) ?? [];
    if (values.length === 0) return this.initialBelief(context);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    if (Math.abs(mean - 0.5) < Number.EPSILON * 4) {
      // Preserve the documented deterministic tie-break without materially
      // changing the probability score used for calibration.
      return values.at(-1) === 1 ? 0.5 + 1e-12 : 0.5 - 1e-12;
    }
    return mean;
  }

  observe(observation) {
    const context = observation.context;
    const before = this.predict(context);
    const values = this.valuesByContext.get(context)
      ?? Array.from({ length: Math.min(this.priorWeight, this.window) }, () => this.initialBelief(context));
    values.push(observation.value ? 1 : 0);
    if (values.length > this.window) values.shift();
    this.valuesByContext.set(context, values);
    this.recordRevision(context, before, this.predict(context), observation);
  }
}

export function createBaseline(name, episode, options = {}) {
  if (name === "no-update") return new NoUpdatePolicy(episode);
  if (name === "naive-overwrite") return new NaiveOverwritePolicy(episode);
  if (name === "majority-recency") return new MajorityRecencyPolicy(episode, options);
  throw new Error(`unknown baseline: ${name}`);
}

export const BASELINE_IDS = Object.freeze(["no-update", "naive-overwrite", "majority-recency"]);
