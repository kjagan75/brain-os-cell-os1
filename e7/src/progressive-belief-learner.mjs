import { EvidenceLedger } from "./evidence-ledger.mjs";

export class ProgressiveBeliefLearner {
  #ledger;
  #observations = new Set();

  constructor({ ledger = new EvidenceLedger() } = {}) {
    if (!ledger || typeof ledger.observe !== "function" || typeof ledger.belief !== "function") {
      throw new TypeError("ledger must implement observe and belief");
    }
    this.#ledger = ledger;
  }

  observe(frame) {
    if (!frame || typeof frame !== "object" || typeof frame.observationId !== "string" ||
      !frame.observationId.trim() || !Array.isArray(frame.entities)) {
      throw new TypeError("frame requires observationId and entities");
    }
    if (this.#observations.has(frame.observationId)) {
      return { recorded: false, duplicateFrame: true, observationId: frame.observationId, subjects: [] };
    }

    const ids = new Set();
    const trackTokens = new Set();
    const subjects = [];
    for (const entity of frame.entities) {
      if (!entity || typeof entity.id !== "string" || !entity.id || ids.has(entity.id) ||
        !entity.facts || typeof entity.facts !== "object" || Array.isArray(entity.facts)) {
        throw new TypeError("frame entities require unique IDs and a facts object");
      }
      ids.add(entity.id);
      if (entity.trackToken !== undefined) {
        if (typeof entity.trackToken !== "string" || !entity.trackToken.trim() || trackTokens.has(entity.trackToken)) {
          throw new TypeError("track tokens must be unique non-empty strings within a frame");
        }
        trackTokens.add(entity.trackToken);
      }

      // Without a sensor tracking token, keep the observation local and abstain
      // from asserting cross-frame identity from incomplete evidence alone.
      const subjectRef = entity.trackToken
        ? `tracked:${entity.trackToken}`
        : `untracked:${frame.observationId}:${entity.id}`;
      const factKeys = Object.keys(entity.facts).sort();
      for (const factKey of factKeys) {
        const fact = entity.facts[factKey];
        if (!fact || typeof fact !== "object" || !["absent", "present"].includes(fact.status)) {
          throw new TypeError("observed facts must have absent or present status");
        }
        const record = {
          observationId: frame.observationId,
          subjectRef,
          factKey,
          status: fact.status
        };
        if (fact.status === "present") {
          if (!Object.hasOwn(fact, "value")) throw new TypeError("present facts require a value");
          record.value = fact.value;
        } else if (Object.hasOwn(fact, "value")) {
          throw new TypeError("absent facts cannot carry a value");
        }
        this.#ledger.observe(record);
      }
      subjects.push({ observationEntityId: entity.id, subjectRef, tracked: Boolean(entity.trackToken) });
    }
    this.#observations.add(frame.observationId);
    return { recorded: true, duplicateFrame: false, observationId: frame.observationId, subjects };
  }

  belief(subjectRef, factKey) {
    return this.#ledger.belief(subjectRef, factKey);
  }

  summary() {
    return {
      observationCount: this.#observations.size,
      beliefs: this.#ledger.summary()
    };
  }
}
