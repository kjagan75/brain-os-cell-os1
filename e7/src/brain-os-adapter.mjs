import { chooseObservation } from "./information-gain-planner.mjs";
import { TemporalBeliefMemory } from "./temporal-belief-memory.mjs";

/**
 * Optional BRAIN-OS integration seam. It exposes evidence ingestion, belief
 * queries and bounded observation recommendations only. It never executes
 * an action or reaches into evaluator/environment state.
 */
export class PartialObservabilityAdapter {
  constructor({ memory = new TemporalBeliefMemory() } = {}) {
    if (!memory || typeof memory.observe !== "function" ||
      typeof memory.belief !== "function" || typeof memory.summary !== "function") {
      throw new TypeError("memory must implement observe, belief and summary");
    }
    this.memory = memory;
  }

  ingest(frame, context) {
    return this.memory.observe(frame, context);
  }

  queryBelief(subjectRef, factKey, context) {
    return this.memory.belief(subjectRef, factKey, context);
  }

  recommendObservation(declaredCandidates) {
    // The planner validates a closed candidate schema and returns a request ID;
    // this adapter deliberately does not execute the selected request.
    return chooseObservation(declaredCandidates);
  }

  status() {
    return this.memory.summary();
  }
}
