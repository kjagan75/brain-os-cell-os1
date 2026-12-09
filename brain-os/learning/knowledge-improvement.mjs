import { randomUUID } from "node:crypto";
import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";

const unit = (value, label) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new TypeError(label + " must be a finite number in [0, 1]");
  }
  return value;
};
const entropy = probability => {
  if (probability <= 0 || probability >= 1) return 0;
  return -(probability * Math.log2(probability) + (1 - probability) * Math.log2(1 - probability));
};

const required = (value, label) => {
  if (typeof value !== "string" || !value.trim()) throw new TypeError(label + " is required");
  return value.trim();
};

/**
 * E005 shared-core learning lifecycle adapter.
 *
 * It coordinates the existing E004 classification view and E004.1P revision
 * repository. It owns no knowledge database, activation graph, or domain model.
 * Prediction, observation and verification traces are persisted in the same
 * shared SQLite file and restored when this adapter is reconstructed.
 */
export class SharedKnowledgeLearningCycle {
  #classification;
  #revisions;
  #minimumIndependentEvidence;
  #minimumQuality;
  #pending = new Map();
  #lineages = new Map();
  #predictions = new Map();
  #trace = [];

  constructor({
    classificationStore,
    revisionRepository,
    minimumIndependentEvidence = 5,
    minimumContradictions = 4,
    priorWeight = 3,
    minimumQuality = 0.8,
    idFactory = randomUUID,
    clock = () => new Date()
  } = {}) {
    if (typeof classificationStore?.getRecord !== "function" ||
        typeof classificationStore?.addRecord !== "function") {
      throw new TypeError("shared classificationStore is required");
    }
    for (const method of ["getCurrent", "bootstrapBelief", "recordDecision", "reviseBelief", "appendLearningEvent", "listLearningJournal"]) {
      if (typeof revisionRepository?.[method] !== "function") {
        throw new TypeError("revisionRepository." + method + " is required");
      }
    }
    if (!Number.isInteger(minimumIndependentEvidence) || minimumIndependentEvidence < 2) {
      throw new TypeError("minimumIndependentEvidence must be an integer >= 2");
    }
    if (!Number.isInteger(minimumContradictions) || minimumContradictions < 2 || minimumContradictions > minimumIndependentEvidence) {
      throw new TypeError("minimumContradictions must be between 2 and minimumIndependentEvidence");
    }
    if (!Number.isFinite(priorWeight) || priorWeight <= 0) throw new TypeError("priorWeight must be positive");
    this.#classification = classificationStore;
    this.#revisions = revisionRepository;
    this.#minimumIndependentEvidence = minimumIndependentEvidence;
    this.minimumContradictions = minimumContradictions;
    this.priorWeight = priorWeight;
    this.#minimumQuality = unit(minimumQuality, "minimumQuality");
    if (typeof idFactory !== "function" || typeof clock !== "function") throw new TypeError("idFactory and clock must be functions");
    this.idFactory = idFactory;
    this.clock = clock;
    // Restore the durable audit trail and any prediction that has not yet received an observation.
    const journal = this.#revisions.listLearningJournal();
    const consumed = new Set(journal.filter(item => item.type === "observation").map(item => item.predictionId));
    for (const item of journal) {
      this.#trace.push({ type: item.type, ...item.payload });
      if (item.type === "prediction" && !consumed.has(item.predictionId)) {
        this.#predictions.set(item.predictionId, Object.freeze({ ...item.payload }));
      }
      if (item.type === "observation") {
        const observation = item.payload;
        const key = item.beliefKey + "::" + observation.context;
        if (observation.decision === "revised") {
          this.#pending.set(key, []);
        } else if (observation.decision !== "unresolved") {
          const lineageSet = this.#lineages.get(item.beliefKey) ?? new Set();
          lineageSet.add(observation.lineageId);
          this.#lineages.set(item.beliefKey, lineageSet);
          const pending = this.#pending.get(key) ?? [];
          pending.push({
            ...observation,
            probability: observation.value ? 1 : 0,
            contradicts: observation.decision === "challenge"
          });
          if (pending.length > this.#minimumIndependentEvidence) pending.shift();
          this.#pending.set(key, pending);
        }
      }
    }
  }

  #recordTrace(type, payload) {
    this.#revisions.appendLearningEvent({
      eventType: type,
      beliefKey: payload.beliefKey,
      predictionId: payload.predictionId ?? null,
      payload,
      occurredAt: payload.recordedAt
        ?? (typeof payload.observedAt === "number" ? new Date(payload.observedAt).toISOString() : payload.observedAt)
        ?? this.clock().toISOString()
    });
    this.#trace.push({ type, ...payload });
  }

  /** Explicitly binds an existing E004 knowledge record to a stable belief key. */
  bootstrap({ beliefKey, recordId, reason = "Explicit E005 registration" } = {}) {
    beliefKey = required(beliefKey, "beliefKey");
    recordId = required(recordId, "recordId");
    const record = this.#classification.getRecord(recordId);
    if (!record) throw new Error("belief record is absent from shared E004 classification");
    const head = this.#revisions.bootstrapBelief({
      beliefKey, recordId, reason,
      evidenceRefs: record.evidenceRefs ?? [],
      confidence: record.confidence ?? null,
      evaluatorDecision: { source: "shared-e004-classification", decision: "explicit-bootstrap" }
    });
    return head;
  }

  /** Records the forecast before the caller reveals the observation. */
  predict({ beliefKey, context, target = "next-observation", probability, dueAt = null } = {}) {
    beliefKey = required(beliefKey, "beliefKey");
    context = required(context, "context");
    const head = this.#revisions.getCurrent(beliefKey);
    if (!head) throw new Error("belief has not been bootstrapped: " + beliefKey);
    if (head.status === "refuted") throw new Error("cannot predict from a refuted belief");
    const storedContext = head.record.metadata?.learningState?.context;
    if (storedContext && storedContext !== context) throw new Error("belief context mismatch: register a separately scoped belief");
    const storedProbability = head.record.metadata?.learningState?.probability;
    probability = unit(probability ?? storedProbability, "probability");
    if (dueAt !== null && !Number.isFinite(Date.parse(dueAt))) throw new TypeError("dueAt must be a valid timestamp");
    const prediction = Object.freeze({
      predictionId: this.idFactory(), beliefKey, recordId: head.record.id,
      version: head.version, context, target: required(target, "target"),
      probability, dueAt, recordedAt: this.clock().toISOString()
    });
    this.#revisions.appendLearningEvent({ eventType: "prediction", beliefKey, predictionId: prediction.predictionId, payload: prediction, occurredAt: prediction.recordedAt });
    this.#predictions.set(prediction.predictionId, prediction);
    this.#trace.push({ type: "prediction", ...prediction });
    return prediction;
  }

  /**
   * Selects the most informative available verification check per unit cost.
   * Each check supplies P(outcome | belief true) and P(outcome | belief false).
   */
  selectVerification({ beliefKey, context, candidates } = {}) {
    beliefKey = required(beliefKey, "beliefKey");
    context = required(context, "context");
    if (!Array.isArray(candidates) || candidates.length === 0) {
      throw new TypeError("verification candidates must be a non-empty array");
    }
    const head = this.#revisions.getCurrent(beliefKey);
    if (!head) throw new Error("belief has not been bootstrapped: " + beliefKey);
    const storedContext = head.record.metadata?.learningState?.context;
    if (storedContext && storedContext !== context) {
      throw new Error("belief context mismatch: register a separately scoped belief");
    }
    const priorProbability = unit(
      head.record.metadata?.learningState?.probability ?? 0.5,
      "current belief probability"
    );
    const ids = new Set();
    const candidateScores = candidates.map(candidate => {
      const id = required(candidate?.id, "verification candidate id");
      if (ids.has(id)) throw new Error("verification candidate IDs must be unique");
      ids.add(id);
      if (!Number.isFinite(candidate.cost) || candidate.cost <= 0) {
        throw new TypeError("verification candidate cost must be positive");
      }
      if (!Array.isArray(candidate.outcomes) || candidate.outcomes.length < 2) {
        throw new TypeError("verification candidate requires at least two outcomes");
      }
      const outcomeIds = new Set();
      let trueMass = 0, falseMass = 0;
      const outcomes = candidate.outcomes.map(outcome => {
        const outcomeId = required(outcome?.id, "verification outcome id");
        if (outcomeIds.has(outcomeId)) throw new Error("verification outcome IDs must be unique");
        outcomeIds.add(outcomeId);
        const likelihoodIfTrue = unit(outcome.likelihoodIfTrue, "likelihoodIfTrue");
        const likelihoodIfFalse = unit(outcome.likelihoodIfFalse, "likelihoodIfFalse");
        trueMass += likelihoodIfTrue;
        falseMass += likelihoodIfFalse;
        return { id: outcomeId, likelihoodIfTrue, likelihoodIfFalse };
      });
      if (Math.abs(trueMass - 1) > 1e-9 || Math.abs(falseMass - 1) > 1e-9) {
        throw new Error("verification outcome likelihoods must sum to one under each hypothesis");
      }
      let expectedPosteriorEntropy = 0;
      for (const outcome of outcomes) {
        const outcomeProbability = priorProbability * outcome.likelihoodIfTrue
          + (1 - priorProbability) * outcome.likelihoodIfFalse;
        if (outcomeProbability === 0) continue;
        const posterior = priorProbability * outcome.likelihoodIfTrue / outcomeProbability;
        expectedPosteriorEntropy += outcomeProbability * entropy(posterior);
      }
      const informationGain = Math.max(0, entropy(priorProbability) - expectedPosteriorEntropy);
      return {
        id, cost: candidate.cost, expectedInformationGain: informationGain,
        informationGainPerCost: informationGain / candidate.cost
      };
    });
    candidateScores.sort((left, right) =>
      right.informationGainPerCost - left.informationGainPerCost || left.id.localeCompare(right.id)
    );
    const best = candidateScores[0]?.expectedInformationGain > 1e-12 ? candidateScores[0] : null;
    const result = {
      beliefKey, recordId: head.record.id, context, priorProbability,
      decision: best ? "selected" : "no-informative-check",
      selectedCheckId: best?.id ?? null,
      expectedInformationGain: best?.expectedInformationGain ?? 0,
      informationGainPerCost: best?.informationGainPerCost ?? 0,
      candidateScores
    };
    this.#recordTrace("verification-selection", result);
    return structuredClone(result);
  }

  /**
   * Evaluates one observation against its prior prediction. Low-quality,
   * unverified, duplicate-lineage or context-mismatched evidence is retained
   * as an unresolved trace and cannot revise validated knowledge.
   */
  observe({ predictionId, observation } = {}) {
    const prediction = this.#predictions.get(required(predictionId, "predictionId"));
    if (!prediction) throw new Error("prediction not found or already consumed");
    this.#predictions.delete(predictionId);
    if (!observation || typeof observation !== "object" || Array.isArray(observation)) {
      throw new TypeError("observation is required");
    }
    const sourceId = required(observation.sourceId, "observation.sourceId");
    const lineageId = required(observation.lineageId, "observation.lineageId");
    const context = required(observation.context, "observation.context");
    const observedAt = observation.observedAt;
    if (!Number.isFinite(observedAt) && !Number.isFinite(Date.parse(observedAt))) {
      throw new TypeError("observation.observedAt must be a timestamp");
    }
    if (typeof observation.value !== "boolean") throw new TypeError("observation.value must be boolean");
    const evidenceRef = required(observation.evidenceRef ?? sourceId, "observation.evidenceRef");
    const baseTrace = {
      predictionId, beliefKey: prediction.beliefKey, recordId: prediction.recordId,
      context, sourceId, lineageId, evidenceRef, value: observation.value,
      quality: unit(observation.quality, "observation.quality"),
      integrity: observation.integrity, observedAt
    };

    let rejection = null;
    if (context !== prediction.context) rejection = "context-mismatch";
    else if (baseTrace.quality < this.#minimumQuality) rejection = "insufficient-quality";
    else if (baseTrace.integrity !== "verified") rejection = "integrity-not-verified";
    else if (this.#lineages.get(prediction.beliefKey)?.has(lineageId)) rejection = "dependent-evidence-lineage";

    if (rejection) {
      const result = { ...baseTrace, decision: "unresolved", reason: rejection };
      this.#recordTrace("observation", result);
      return result;
    }

    const current = this.#revisions.getCurrent(prediction.beliefKey);
    if (!current) throw new Error("belief head disappeared during observation");
    if (current.record.id !== prediction.recordId) {
      const result = { ...baseTrace, decision: "unresolved", reason: "stale-prediction" };
      this.#recordTrace("observation", result);
      return result;
    }
    const lineageSet = this.#lineages.get(prediction.beliefKey) ?? new Set();
    lineageSet.add(lineageId);
    this.#lineages.set(prediction.beliefKey, lineageSet);

    const currentProbability = current.record.metadata?.learningState?.probability ?? prediction.probability;
    const contradicts = (observation.value ? 1 : 0) !== (currentProbability >= 0.5 ? 1 : 0);
    const key = prediction.beliefKey + "::" + prediction.context;
    const pending = this.#pending.get(key) ?? [];
    pending.push({ ...baseTrace, predictionId, probability: observation.value ? 1 : 0, contradicts });
    if (pending.length > this.#minimumIndependentEvidence) pending.shift();
    this.#pending.set(key, pending);
    const contradictionCount = pending.filter(item => item.contradicts).length;

    if (contradicts && current.status === "active") {
      this.#revisions.recordDecision({
        beliefKey: prediction.beliefKey, expectedCurrentRecordId: current.record.id,
        eventType: "challenge", reason: "A verified independent observation conflicts with the current belief",
        observationRefs: [predictionId], evidenceRefs: [evidenceRef],
        evaluatorDecision: { gate: "challenge-only", quality: baseTrace.quality, lineageId },
        confidenceBefore: current.record.confidence
      });
    }

    if (pending.length === this.#minimumIndependentEvidence && contradictionCount >= this.minimumContradictions) {
      const evidenceRefs = [...new Set(pending.map(item => item.evidenceRef))];
      const observedTotal = pending.reduce((sum, item) => sum + item.probability, 0);
      const nextProbability = (this.priorWeight * currentProbability + observedTotal) / (this.priorWeight + pending.length);
      const nextRecord = {
        id: this.idFactory(),
        content: current.record.content + " [E005 revised from independent observations]",
        createdAt: this.clock().toISOString(),
        metadata: {
          ...current.record.metadata,
          learningState: { ...(current.record.metadata?.learningState ?? {}), probability: nextProbability, context: prediction.context },
          revision: { priorRecordId: current.record.id, observationCount: pending.length }
        }
      };
      const classified = {
        id: nextRecord.id, content: nextRecord.content,
        kind: current.record.kind ?? "hypothesis", status: "validated",
        confidence: Math.min(0.99, Math.max(0.8, baseTrace.quality)),
        tags: current.record.tags ?? [],
        provenance: { sourceType: "experiment", sourceRef: "E005-shared-learning-cycle", recordedAt: nextRecord.createdAt },
        evidenceRefs
      };
      // Validate the new immutable E004 record before committing its shared-store version.
      normalizeKnowledgeRecord(classified);
      const revised = this.#revisions.reviseBelief({
        beliefKey: prediction.beliefKey, expectedCurrentRecordId: current.record.id,
        newRecord: nextRecord, reason: "Repeated independent verified observations support a changed belief",
        observationRefs: pending.map(item => item.predictionId),
        evidenceRefs,
        evaluatorDecision: { gate: "passed", independentLineages: pending.length, contradictionCount, minimumRequired: this.#minimumIndependentEvidence, minimumContradictions: this.minimumContradictions, priorWeight: this.priorWeight },
        confidenceBefore: current.record.confidence, confidenceAfter: classified.confidence
      });
      this.#classification.addRecord(classified);
      this.#pending.set(key, []);
      const result = { ...baseTrace, decision: "revised", currentRecordId: revised.record.id, probability: nextProbability };
      this.#recordTrace("observation", result);
      return result;
    }

    if (current.status === "challenged" && pending.length === this.#minimumIndependentEvidence && contradictionCount <= 1) {
      this.#revisions.recordDecision({
        beliefKey: prediction.beliefKey, expectedCurrentRecordId: current.record.id,
        eventType: "reaffirm", reason: "Independent verified observations no longer support the challenge",
        observationRefs: pending.map(item => item.predictionId),
        evidenceRefs: [...new Set(pending.map(item => item.evidenceRef))],
        evaluatorDecision: { gate: "reaffirmed", independentLineages: pending.length, contradictionCount },
        confidenceBefore: current.record.confidence
      });
    }
    const result = {
      ...baseTrace,
      decision: contradicts ? "challenge" : "retain",
      reason: contradicts ? "awaiting-independent-confirmation" : "observation-consistent-with-current-belief",
      independentObservations: pending.length,
      independentContradictions: contradictionCount
    };
    this.#recordTrace("observation", result);
    return result;
  }

  getTrace() { return structuredClone(this.#trace); }
}
