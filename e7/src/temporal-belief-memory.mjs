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
  #lastFactObservation = new Map();
  #authoritativeCurrent = new Map();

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
    const frameKey = JSON.stringify([episodeId, frame.observationId]);
    const fingerprint = JSON.stringify([episodeId, tick, frame]);
    // Check exact replay before monotonicity: an old, identical delivery is
    // idempotent and must not be mistaken for a new out-of-order observation.
    if (this.#frames.has(frameKey)) {
      if (this.#frames.get(frameKey) !== fingerprint) {
        throw new Error("observationId cannot be reused with different temporal frame content");
      }
      return { recorded: false, duplicateFrame: true, episodeId, tick, subjects: [] };
    }
    if (previous !== undefined && tick < previous) throw new RangeError("episode ticks must be monotonic");

    // A current-state view is updated only by an explicitly authoritative
    // snapshot/transition. Mere later contradictory observations remain contested.
    const temporalUpdates = [];
    for (const entity of frame.entities ?? []) {
      if (!entity.trackToken) continue;
      const scopedSubject = `tracked:${episodeId}::${entity.trackToken}`;
      for (const [factKey, fact] of Object.entries(entity.facts ?? {})) {
        if (fact?.temporal === undefined) continue;
        const temporal = fact.temporal;
        if (!temporal || typeof temporal !== "object" || Array.isArray(temporal) ||
            !["authoritative-snapshot", "authoritative-transition"].includes(temporal.kind)) {
          throw new TypeError("temporal fact metadata must declare an authoritative snapshot or transition");
        }
        const allowed = temporal.kind === "authoritative-snapshot"
          ? ["kind"] : ["kind", "supersedesObservationId"];
        if (Object.keys(temporal).some(key => !allowed.includes(key))) {
          throw new TypeError("temporal fact metadata contains undeclared fields");
        }
        if (temporal.kind === "authoritative-transition") {
          if (typeof temporal.supersedesObservationId !== "string" || !temporal.supersedesObservationId.trim()) {
            throw new TypeError("authoritative transitions must identify the superseded observation");
          }
          const factKeyRef = JSON.stringify([episodeId, scopedSubject, factKey]);
          const priorObservation = this.#lastFactObservation.get(factKeyRef);
          if (priorObservation !== `${episodeId}::${temporal.supersedesObservationId}`) {
            throw new Error("authoritative transition must supersede the latest observed fact evidence");
          }
        }
        temporalUpdates.push({ scopedSubject, factKey, state: fact.status, value: fact.value,
          kind: temporal.kind });
      }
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
        const factRef = JSON.stringify([episodeId, subject.subjectRef, factKey]);
        this.#lastFactSeen.set(factRef, tick);
        this.#lastFactObservation.set(factRef, `${episodeId}::${frame.observationId}`);
      }
    }
    for (const update of temporalUpdates) {
      this.#authoritativeCurrent.set(JSON.stringify([episodeId, update.scopedSubject, update.factKey]), {
        state: update.state, ...(update.state === "present" ? { value: update.value } : {}),
        tick, observationId: frame.observationId
      });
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
    const latestEpisodeTick = this.#episodes.get(episodeId);
    // The learner retains aggregate evidence, not historical snapshots. Refuse
    // a query before the latest ingested tick rather than leaking future facts
    // into an apparent historical view.
    if (latestEpisodeTick !== undefined && tick < latestEpisodeTick) {
      throw new RangeError("historical belief queries are unsupported; tick precedes latest observed episode tick");
    }
    const scopedSubjectRef = subjectRef.startsWith("tracked:")
      ? `tracked:${episodeId}::${subjectRef.slice("tracked:".length)}`
      : subjectRef;
    const belief = this.#learner.belief(scopedSubjectRef, factKey);
    const factTick = this.#lastFactSeen.get(JSON.stringify([episodeId, scopedSubjectRef, factKey]));
    const subjectTick = this.#lastSeen.get(JSON.stringify([episodeId, scopedSubjectRef]));
    const ageTicks = factTick === undefined ? null : Math.max(0, tick - factTick);
    const freshness = factTick === undefined ? "unseen" : ageTicks > this.staleAfterTicks ? "stale" : "fresh";
    const currentState = this.#authoritativeCurrent.get(JSON.stringify([episodeId, scopedSubjectRef, factKey])) ?? null;
    return {
      ...belief,
      currentState,
      currentStateIsAuthoritative: currentState !== null,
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
