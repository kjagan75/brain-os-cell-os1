const clamp = value => Math.max(0, Math.min(1, value));

class BasePolicy {
  constructor(episode) {
    this.episodeId = episode.episodeId;
    this.initialBeliefs = { ...episode.initialBeliefs };
    this.revisions = [];
  }
  recordRevision(context, before, after, observation) {
    if ((before >= 0.5) !== (after >= 0.5)) {
      this.revisions.push({ index: observation.index, context, before, after });
    }
  }
}

export class NoUpdatePolicy extends BasePolicy {
  predict(context) { return this.initialBeliefs[context] ?? 0.5; }
  observe() {}
}

export class NaiveOverwritePolicy extends BasePolicy {
  constructor(episode) {
    super(episode);
    this.belief = Object.values(episode.initialBeliefs)[0] ?? 0.5;
  }
  predict() { return this.belief; }
  observe(observation) {
    const before = this.belief;
    this.belief = observation.value ? 1 : 0;
    this.recordRevision(observation.context, before, this.belief, observation);
  }
}

export class MajorityRecencyPolicy extends BasePolicy {
  constructor(episode, { window = 7 } = {}) {
    super(episode);
    if (!Number.isInteger(window) || window < 1) throw new Error("window must be a positive integer");
    this.window = window;
    this.values = [];
  }
  predict() {
    if (this.values.length === 0) return Object.values(this.initialBeliefs)[0] ?? 0.5;
    return this.values.reduce((sum, value) => sum + value, 0) / this.values.length;
  }
  observe(observation) {
    const before = this.predict();
    this.values.push(observation.value ? 1 : 0);
    if (this.values.length > this.window) this.values.shift();
    this.recordRevision(observation.context, before, this.predict(), observation);
  }
}

export function createBaseline(name, episode, options = {}) {
  if (name === "no-update") return new NoUpdatePolicy(episode);
  if (name === "naive-overwrite") return new NaiveOverwritePolicy(episode);
  if (name === "majority-recency") return new MajorityRecencyPolicy(episode, options);
  throw new Error(`unknown baseline: ${name}`);
}

export const BASELINE_IDS = Object.freeze(["no-update", "naive-overwrite", "majority-recency"]);
