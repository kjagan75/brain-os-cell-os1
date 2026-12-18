import { ProgressiveBeliefLearner } from "./progressive-belief-learner.mjs";

/**
 * Adds episode time and freshness metadata without converting disappearance
 * into negative evidence. Staleness is a view over retained evidence; it does
 * not delete or rewrite the underlying belief.
 */
export class TemporalBeliefMemory {
  #learner;
  #episodes = new Map();
  #frames = new Map();
  #lastSeen = new Map();
  #lastFactSeen = new Map();

  constructor({ learner = new ProgressiveBeliefLearner(), staleAfterTicks = 3 } = {}) {
    if (!learner || typeof learner.observe !== "function" || typeof learner.belief !== "function") {
      throw new TypeError("learner must implement observe and belief");
    }
    if (!Number.isInteger(staleAfterTicks) || staleAfterTicks < 1) {
      throw new RangeError("staleAfterTicks must be a positive integer");
    }
    this.#learner = learner;
    this.staleAfterTicks = staleAfterTicks;
  }

  observe(frame, { episodeId, tick } = {}) {
    if (typeof episodeId !== "string" || !episodeId.trim()) {
      throw new TypeError("episodeId must be a non-empty opaque token");
    }
    if (!Number.isInteger(tick) || tick < 0) throw new RangeError("tick must be a non-negative integer");
    if (frame?.tick !== undefined && frame.tick !== tick) {
      throw new RangeError("temporal context tick must match the observation frame tick");
    }
    if (!frame || typeof frame.observationId !== "string" || !frame.observationId.trim()) {
      throw new TypeError("frame requires an observationId");
    }
    const previous = this.#episodes.get(episodeId);
    if (previous !== undefined && tick < previous) throw new RangeError("episode ticks must be monotonic");
    const frameKey = JSON.stringify([episodeId, frame.observationId]);
    const fingerprint = JSON.stringify([episodeId, tick, frame]);
    if (this.#frames.has(frameKey)) {
      if (this.#frames.get(frameKey) !== fingerprint) {
        throw new Error("observationId cannot be reused with different temporal frame content");
      }
      return { recorded: false, duplicateFrame: true, episodeId, tick, subjects: [] };
    }

    // Namespace both evidence IDs and sensor tokens by episode. A token is
    // only meaningful inside its sensor episode and must never join evidence
    // across episodes, even if an upstream provider accidentally reuses it.
    const scopedFrame = {
      ...frame,
      observationId: `${episodeId}::${frame.observationId}`,
      entities: frame.entities.map(entity => entity.trackToken
        ? { ...entity, trackToken: `${episodeId}::${entity.trackToken}` }
        : entity)
    };

    // The wrapped learner validates the entire frame atomically before any
    // temporal metadata is committed.
    const result = this.#learner.observe(scopedFrame);
    for (const subject of result.subjects) {
      if (!subject.tracked) continue;
      const key = JSON.stringify([episodeId, subject.subjectRef]);
      this.#lastSeen.set(key, tick);
      const entity = frame.entities.find(item => item.id === subject.observationEntityId);
      for (const factKey of Object.keys(entity.facts)) {
        this.#lastFactSeen.set(JSON.stringify([episodeId, subject.subjectRef, factKey]), tick);
      }
    }
    this.#episodes.set(episodeId, Math.max(previous ?? -1, tick));
    this.#frames.set(frameKey, fingerprint);
    return { ...result, episodeId, tick };
  }

  belief(subjectRef, factKey, { episodeId, tick } = {}) {
    if (typeof episodeId !== "string" || !episodeId.trim()) {
      throw new TypeError("episodeId must be a non-empty opaque token");
    }
    if (!Number.isInteger(tick) || tick < 0) throw new RangeError("tick must be a non-negative integer");
    const scopedSubjectRef = subjectRef.startsWith("tracked:")
      ? `tracked:${episodeId}::${subjectRef.slice("tracked:".length)}`
      : subjectRef;
    const belief = this.#learner.belief(scopedSubjectRef, factKey);
    const factTick = this.#lastFactSeen.get(JSON.stringify([episodeId, scopedSubjectRef, factKey]));
    const subjectTick = this.#lastSeen.get(JSON.stringify([episodeId, scopedSubjectRef]));
    const ageTicks = factTick === undefined ? null : Math.max(0, tick - factTick);
    const freshness = factTick === undefined ? "unseen" : ageTicks > this.staleAfterTicks ? "stale" : "fresh";
    return {
      ...belief,
      freshness,
      ageTicks,
      lastObservedTick: factTick ?? null,
      lastSeenTick: subjectTick ?? null
    };
  }

  summary() {
    return {
      observationCount: this.#frames.size,
      episodeCount: this.#episodes.size,
      retainedBeliefCount: this.#learner.summary().beliefs.length
    };
  }
}
