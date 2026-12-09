import { SharedKnowledgeLearningCycle } from "../../brain-os/learning/knowledge-improvement.mjs";
import { knowledgeClassificationMetadata } from "../../e0042b/src/knowledge-classification.mjs";

/**
 * Benchmark adapter for the real shared E004/E005 lifecycle.
 * It receives only the public episode and the observation currently being
 * evaluated. It never receives evaluator truth, scenario labels or future data.
 */
export class SharedCoreCandidatePolicy {
  #episode;
  #classification;
  #knowledgeStore;
  #revisionRepository;
  #cycle;
  #beliefKeys = new Map();
  #pendingPredictions = new Map();
  #idCounter = 0;
  #clockCounter = 0;
  revisions = [];

  constructor({ episode, classificationStore, knowledgeStore, revisionRepository, namespace, learningParameters = {}, driftDetectorOptions = {}, driftDetectionEnabled = true } = {}) {
    if (!episode || !Array.isArray(episode.observations) || !episode.initialBeliefs) {
      throw new TypeError("public benchmark episode is required");
    }
    if (typeof classificationStore?.addRecord !== "function" ||
        typeof classificationStore?.getRecord !== "function") {
      throw new TypeError("shared E004 classification store is required");
    }
    if (typeof knowledgeStore?.add !== "function") throw new TypeError("shared E004.1P knowledge store is required");
    if (typeof revisionRepository?.bootstrapBelief !== "function") {
      throw new TypeError("shared E005 revision repository is required");
    }
    if (typeof namespace !== "string" || !namespace.trim()) throw new TypeError("candidate namespace is required");
    this.#episode = episode;
    this.#classification = classificationStore;
    this.#knowledgeStore = knowledgeStore;
    this.#revisionRepository = revisionRepository;
    this.namespace = namespace;
    const {
      minimumIndependentEvidence = 5,
      minimumContradictions = 4,
      firstRevisionEvidenceWindowSize = minimumIndependentEvidence,
      firstRevisionMinimumContradictions = minimumContradictions,
      subsequentConfirmationWindows = 3,
      priorWeight = 1,
      predictionLearningRate = 0.25,
      minimumQuality = 0.8
    } = learningParameters;
    this.learningParameters = { minimumIndependentEvidence, minimumContradictions, firstRevisionEvidenceWindowSize, firstRevisionMinimumContradictions, subsequentConfirmationWindows, priorWeight, predictionLearningRate, minimumQuality };
    this.#cycle = new SharedKnowledgeLearningCycle({
      classificationStore,
      revisionRepository,
      ...this.learningParameters,
      // Each benchmark episode restores only its own belief journal, while the
      // shared SQLite repository continues to serve every episode.
      beliefKeyPrefix: "e005:" + this.namespace + ":",
      driftDetectorOptions,
      driftDetectionEnabled,
      idFactory: () => this.#nextId(),
      clock: () => new Date(Date.UTC(2026, 0, 1) + this.#clockCounter++ * 1000)
    });
    const idPrefix = "e005-" + this.namespace.replace(/[^a-zA-Z0-9_-]/g, "-") + "-";
    for (const prediction of this.#cycle.getPendingPredictions()) {
      this.#pendingPredictions.set(prediction.context, prediction);
      this.#beliefKeys.set(prediction.context, prediction.beliefKey);
    }
    for (const item of this.#cycle.getTrace()) {
      for (const value of [item.predictionId, item.recordId, item.currentRecordId]) {
        if (typeof value !== "string" || !value.startsWith(idPrefix)) continue;
        const suffix = Number(value.slice(idPrefix.length));
        if (Number.isSafeInteger(suffix)) this.#idCounter = Math.max(this.#idCounter, suffix);
      }
    }
  }

  #nextId() {
    const prefix = "e005-" + this.namespace.replace(/[^a-zA-Z0-9_-]/g, "-") + "-";
    let id;
    do {
      this.#idCounter += 1;
      id = prefix + this.#idCounter;
    } while (this.#classification.getRecord(id));
    return id;
  }

  async #ensureContext(context) {
    if (this.#beliefKeys.has(context)) return this.#beliefKeys.get(context);
    const beliefKey = "e005:" + this.namespace + ":" + context;
    const existing = this.#revisionRepository.getCurrent(beliefKey);
    if (existing) {
      if (!this.#classification.getRecord(existing.record.id)) {
        throw new Error("persisted candidate belief is missing from the restored shared classification store");
      }
      this.#beliefKeys.set(context, beliefKey);
      const suffix = Number(existing.record.id.split("-").at(-1));
      if (Number.isSafeInteger(suffix)) this.#idCounter = Math.max(this.#idCounter, suffix);
      return beliefKey;
    }
    const probability = this.#episode.initialBeliefs[context] ?? 0.5;
    const createdAt = new Date(Date.UTC(2026, 0, 1) + this.#clockCounter++ * 1000).toISOString();
    const record = {
      id: this.#nextId(),
      content: "Benchmark belief for context " + context,
      createdAt,
      metadata: { learningState: { probability, context } }
    };
    const classified = {
      id: record.id,
      content: record.content,
      kind: "rule",
      status: "validated",
      confidence: Math.max(0.5, probability),
      tags: ["e005-benchmark"],
      provenance: { sourceType: "experiment", sourceRef: "E005-public-benchmark-initial", recordedAt: createdAt },
      evidenceRefs: ["initial:" + this.namespace + ":" + context]
    };
    record.metadata.classification = knowledgeClassificationMetadata(classified);
    await this.#knowledgeStore.add(record);
    this.#classification.addRecord(classified);
    this.#cycle.bootstrap({ beliefKey, recordId: record.id, reason: "Explicit benchmark episode bootstrap" });
    this.#beliefKeys.set(context, beliefKey);
    return beliefKey;
  }

  async predict(context) {
    const beliefKey = await this.#ensureContext(context);
    const prediction = this.#cycle.predict({ beliefKey, context });
    this.#pendingPredictions.set(context, prediction);
    return prediction.probability;
  }

  async observe(observation) {
    const prediction = this.#pendingPredictions.get(observation.context);
    if (!prediction) throw new Error("candidate observation has no preceding prediction");
    // Keep the prediction available until the shared cycle has durably accepted
    // the observation. If persistence fails, the caller can retry the same input.
    const result = this.#cycle.observe({
      predictionId: prediction.predictionId,
      observation: {
        value: observation.value,
        context: observation.context,
        sourceId: observation.sourceId,
        lineageId: observation.lineageId,
        evidenceRef: observation.sourceId,
        quality: observation.quality,
        integrity: observation.integrity,
        observedAt: observation.observedAt,
        index: observation.index
      }
    });
    this.#pendingPredictions.delete(observation.context);
    if (result.decision === "revised") {
      this.revisions.push({
        index: observation.index,
        context: observation.context,
        before: result.probabilityBefore ?? prediction.probability,
        after: result.probability,
        confirmationEvidence: result.confirmationEvidence ?? [],
        confirmationWindowContradictionCounts: result.confirmationWindowContradictionCounts ?? [],
        confirmationWindowEvidenceSize: result.confirmationWindowEvidenceSize ?? null,
        confirmationWindowsRequired: result.confirmationWindowsRequired ?? null,
        recentEvidenceWindowSize: result.recentEvidenceWindowSize ?? null,
        recentEvidenceContradictionCount: result.recentEvidenceContradictionCount ?? null
      });
    }
    return result;
  }

  getTrace() {
    return this.#cycle.getTrace();
  }
}
