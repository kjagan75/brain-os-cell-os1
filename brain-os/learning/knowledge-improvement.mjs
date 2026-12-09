import { randomUUID } from "node:crypto";
import { normalizeKnowledgeRecord, knowledgeClassificationMetadata } from "../../e0042b/src/knowledge-classification.mjs";
import { BidirectionalPageHinkleyResidualDetector, ConfirmedResidualShiftDetector } from "./sequential-drift-detector.mjs";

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
  #firstRevisionEvidenceWindowSize;
  #firstRevisionMinimumContradictions;
  #subsequentConfirmationWindows;
  #minimumQuality;
  #predictionPriorWeight;
  #pending = new Map();
  #lineages = new Map();
  #predictions = new Map();
  #forecast = new Map();
  #predictionLearningRate;
  #trace = [];
  #driftDetectors = new Map();
  #driftChallenges = new Set();
  #driftDetectorOptions;
  #driftDetectionEnabled;

  constructor({
    classificationStore,
    revisionRepository,
    minimumIndependentEvidence = 5,
    minimumContradictions = 4,
    firstRevisionEvidenceWindowSize = minimumIndependentEvidence,
    firstRevisionMinimumContradictions = minimumContradictions,
    subsequentConfirmationWindows = 3,
    priorWeight = 3,
    minimumQuality = 0.8,
    predictionLearningRate = 0.25,
    beliefKeyPrefix = null,
    idFactory = randomUUID,
    clock = () => new Date(),
    driftDetectorOptions = {},
    driftDetectionEnabled = true
  } = {}) {
    if (typeof classificationStore?.getRecord !== "function" ||
        typeof classificationStore?.addRecord !== "function") {
      throw new TypeError("shared classificationStore is required");
    }
    for (const method of ["getCurrent", "bootstrapBelief", "recordDecision", "recordDecisionWithLearningEvent", "reviseBelief", "reviseBeliefWithLearningEvent", "appendLearningEvent", "listLearningJournal"]) {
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
    if (!Number.isInteger(firstRevisionEvidenceWindowSize) || firstRevisionEvidenceWindowSize < minimumIndependentEvidence || firstRevisionEvidenceWindowSize > 24) {
      throw new TypeError("firstRevisionEvidenceWindowSize must be between minimumIndependentEvidence and 24");
    }
    if (!Number.isInteger(firstRevisionMinimumContradictions) || firstRevisionMinimumContradictions < 2 || firstRevisionMinimumContradictions > firstRevisionEvidenceWindowSize) {
      throw new TypeError("firstRevisionMinimumContradictions must be between 2 and firstRevisionEvidenceWindowSize");
    }
    if (!Number.isInteger(subsequentConfirmationWindows) || subsequentConfirmationWindows < 2 || subsequentConfirmationWindows > 6) {
      throw new TypeError("subsequentConfirmationWindows must be an integer between 2 and 6");
    }
    if (!Number.isFinite(priorWeight) || priorWeight <= 0) throw new TypeError("priorWeight must be positive");
    unit(predictionLearningRate, "predictionLearningRate");
    if (predictionLearningRate <= 0) throw new TypeError("predictionLearningRate must be greater than zero");
    this.#classification = classificationStore;
    this.#revisions = revisionRepository;
    this.#minimumIndependentEvidence = minimumIndependentEvidence;
    this.#firstRevisionEvidenceWindowSize = firstRevisionEvidenceWindowSize;
    this.#firstRevisionMinimumContradictions = firstRevisionMinimumContradictions;
    this.#subsequentConfirmationWindows = subsequentConfirmationWindows;
    this.minimumContradictions = minimumContradictions;
    this.priorWeight = priorWeight;
    this.#predictionLearningRate = predictionLearningRate;
    this.#minimumQuality = unit(minimumQuality, "minimumQuality");
    if (beliefKeyPrefix !== null) beliefKeyPrefix = required(beliefKeyPrefix, "beliefKeyPrefix");
    if (typeof idFactory !== "function" || typeof clock !== "function") throw new TypeError("idFactory and clock must be functions");
    this.idFactory = idFactory;
    this.clock = clock;
    if (!driftDetectorOptions || typeof driftDetectorOptions !== "object" || Array.isArray(driftDetectorOptions)) {
      throw new TypeError("driftDetectorOptions must be an object");
    }
    this.#driftDetectorOptions = structuredClone(driftDetectorOptions);
    if (typeof driftDetectionEnabled !== "boolean") throw new TypeError("driftDetectionEnabled must be boolean");
    this.#driftDetectionEnabled = driftDetectionEnabled;
    // Restore the complete scoped audit trail using keyset pages. Never silently
    // truncate recovery at the repository's per-query page limit.
    const journal = [];
    let afterSequence = 0;
    while (true) {
      const page = this.#revisions.listLearningJournal({
        beliefKeyPrefix, limit: 10000, afterSequence
      });
      journal.push(...page);
      if (page.length < 10000) break;
      const nextSequence = page.at(-1)?.sequence;
      if (!Number.isSafeInteger(nextSequence) || nextSequence <= afterSequence) {
        throw new Error("learning journal pagination did not advance");
      }
      afterSequence = nextSequence;
    }
    const consumed = new Set(journal.filter(item => item.type === "observation").map(item => item.predictionId));
    for (const item of journal) {
      if (item.type === "drift-detector") this.#restoreDriftEvent(item);
      this.#trace.push({ type: item.type, eventId: item.eventId, sequence: item.sequence, ...item.payload });
      if (item.type === "prediction") {
        const prediction = item.payload;
        const key = item.beliefKey + "::" + prediction.context;
        if (!this.#forecast.has(key)) this.#forecast.set(key, prediction.probability);
        if (!consumed.has(item.predictionId)) {
          this.#predictions.set(item.predictionId, Object.freeze({ ...prediction }));
        }
      }
      if (item.type === "observation") {
        const observation = item.payload;
        const key = item.beliefKey + "::" + observation.context;
        const legacyChallengeStart = !observation.evidenceGate && observation.decision === "challenge";
        if (observation.decision === "unresolved" || legacyChallengeStart
            || ["challenge-started", "reaffirmed", "revised", "window-rejected"].includes(observation.evidenceGate)) {
          this.#pending.set(key, []);
        }
        if (observation.decision !== "unresolved") {
          const priorForecast = this.#forecast.get(key) ?? 0.5;
          const forecast = Number.isFinite(observation.forecastProbability)
            ? observation.forecastProbability
            : this.#predictionLearningRate * (observation.value ? 1 : 0)
              + (1 - this.#predictionLearningRate) * priorForecast;
          this.#forecast.set(key, forecast);
          const lineageSet = this.#lineages.get(item.beliefKey) ?? new Set();
          lineageSet.add(observation.lineageId);
          this.#lineages.set(item.beliefKey, lineageSet);
          if (!legacyChallengeStart && !["challenge-started", "reaffirmed", "revised", "window-rejected"].includes(observation.evidenceGate)) {
            const pending = this.#pending.get(key) ?? [];
            pending.push({
              ...observation,
              probability: observation.value ? 1 : 0,
              contradicts: Boolean(observation.contradicts)
            });
            const head = this.#revisions.getCurrent(item.beliefKey);
            const windowSize = head?.version > 1
              ? this.#minimumIndependentEvidence * this.#subsequentConfirmationWindows
              : this.#firstRevisionEvidenceWindowSize;
            while (pending.length > windowSize) pending.shift();
            this.#pending.set(key, pending);
          }
        }
      }
    }
  }

  #driftKey(beliefKey, context) {
    return JSON.stringify([beliefKey, context]);
  }

  #getDriftDetector(key, options = this.#driftDetectorOptions, detectorName = "confirmed-residual-shift") {
    const current = this.#driftDetectors.get(key);
    if (current?.detectorName === detectorName) return current.detector;
    // A detector-version change starts a fresh, explicit reference regime.
    // The next journal event records the selected algorithm and its snapshot.
    // Historical journals stored confirmationsRequired=1 even though the
    // old implementation's accumulator was fixed at two-of-three. Normalize
    // that legacy metadata to its actual effective behaviour during replay.
    const effectiveOptions = detectorName === "confirmed-residual-shift"
      && options?.confirmationsRequired === 1
      ? { ...options, confirmationsRequired: 2 }
      : options;
    const detector = detectorName === "bidirectional-page-hinkley-residual"
      ? new BidirectionalPageHinkleyResidualDetector(effectiveOptions)
      : new ConfirmedResidualShiftDetector(effectiveOptions);
    this.#driftDetectors.set(key, { detectorName, detector });
    return detector;
  }

  #restoreDriftEvent(item) {
    const payload = item.payload;
    const key = this.#driftKey(item.beliefKey, required(payload.context, "drift event context"));
    const detector = this.#getDriftDetector(key, payload.options ?? this.#driftDetectorOptions, payload.detector ?? "bidirectional-page-hinkley-residual");
    if (payload.kind === "reset") {
      detector.reset();
      this.#driftChallenges.delete(key);
      return;
    }
    if (payload.kind !== "update" || !Number.isFinite(payload.residual)) {
      throw new Error("invalid persisted drift-detector event");
    }
    const result = detector.update(payload.residual);
    const actualSnapshot = detector.snapshot();
    const legacyConfirmationSnapshot = payload.detector === "confirmed-residual-shift"
      && payload.options?.confirmationsRequired === 1
      && payload.snapshot?.confirmationWindowSize === undefined;
    let snapshotMatches = JSON.stringify(actualSnapshot) === JSON.stringify(payload.snapshot);
    if (legacyConfirmationSnapshot) {
      const { confirmationsRequired: storedConfirmations, ...storedState } = payload.snapshot;
      const {
        confirmationsRequired: actualConfirmations,
        confirmationWindowSize: actualConfirmationWindowSize,
        ...actualState
      } = actualSnapshot;
      snapshotMatches = storedConfirmations === 1
        && actualConfirmations === 2
        && actualConfirmationWindowSize === 3
        && actualSnapshot.evidence.requiredEvidence === 2
        && JSON.stringify(actualState) === JSON.stringify(storedState);
    }
    if (JSON.stringify(result) !== JSON.stringify(payload.result) || !snapshotMatches) {
      throw new Error("drift detector journal replay diverged for " + item.eventId);
    }
    if (result.signal) this.#driftChallenges.add(key);
    if (payload.resetAfterSignal) detector.reset();
  }

  #recordDriftReset(prediction, reason, occurredAt, observationIndex = null) {
    if (!this.#driftDetectionEnabled) return;
    const key = this.#driftKey(prediction.beliefKey, prediction.context);
    const detector = this.#getDriftDetector(key, this.#driftDetectorOptions, "confirmed-residual-shift");
    detector.reset();
    this.#driftChallenges.delete(key);
    const payload = {
      kind: "reset", detector: "confirmed-residual-shift", context: prediction.context,
      predictionId: prediction.predictionId, observationIndex, reason, recordedAt: occurredAt,
      options: this.#driftDetectorOptions
    };
    this.#revisions.appendLearningEvent({
      eventId: "drift:" + prediction.predictionId + ":reset",
      eventType: "drift-detector", beliefKey: prediction.beliefKey,
      payload, occurredAt
    });
    this.#trace.push({ type: "drift-detector", ...payload });
  }

  #recordDriftObservation(prediction, observation, occurredAt) {
    if (!this.#driftDetectionEnabled) return { signal: false, challengeOpen: false };
    const key = this.#driftKey(prediction.beliefKey, prediction.context);
    const detector = this.#getDriftDetector(key);
    // Absolute forecast residual uses only the probability fixed before this
    // observation was revealed. No scenario labels or evaluator metadata enter.
    const residual = Math.abs((observation.value ? 1 : 0) - prediction.probability);
    const result = detector.update(residual);
    const snapshot = detector.snapshot();
    const payload = {
      kind: "update", detector: "confirmed-residual-shift", context: prediction.context,
      predictionId: prediction.predictionId, observationIndex: observation.index ?? null,
      residual, result, snapshot, resetAfterSignal: false,
      options: this.#driftDetectorOptions, signal: result.signal, recordedAt: occurredAt
    };
    this.#revisions.appendLearningEvent({
      eventId: "drift:" + prediction.predictionId + ":update",
      eventType: "drift-detector", beliefKey: prediction.beliefKey,
      payload, occurredAt
    });
    if (result.signal) {
      this.#driftChallenges.add(key);
      // The confirmed detector has already adopted the new regime as its baseline.
    }
    this.#trace.push({ type: "drift-detector", ...payload });
    return { ...result, context: prediction.context, challengeOpen: this.#driftChallenges.has(key) };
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
    const baseProbability = unit(probability ?? storedProbability, "probability");
    probability = this.#forecast.get(beliefKey + "::" + context) ?? baseProbability;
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
   * Executes the selected check through a caller-supplied deterministic adapter.
   * The executor must return an explicit verified, unavailable or failed status.
   * Only verified results may carry evidence metadata; this method records the
   * result but deliberately does not revise a belief or infer evaluator truth.
   */
  async executeVerification({ beliefKey, context, candidates, executor } = {}) {
    if (typeof executor !== "function") throw new TypeError("verification executor is required");
    const selection = this.selectVerification({ beliefKey, context, candidates });
    const candidate = candidates.find(item => item.id === selection.selectedCheckId);
    let result;
    if (!candidate) {
      result = { status: "unavailable", reason: "no-informative-check", selectedCheckId: null };
    } else {
      try {
        const response = await executor({
          checkId: candidate.id, candidate: structuredClone(candidate),
          beliefKey, context
        });
        if (!response || !["verified", "unavailable", "failed"].includes(response.status)) {
          throw new TypeError("executor must return status verified, unavailable or failed");
        }
        if (response.status === "verified") {
          const outcomeId = required(response.outcomeId, "verification outcomeId");
          if (!candidate.outcomes.some(item => item.id === outcomeId)) {
            throw new Error("executor returned an outcome not declared by the selected check");
          }
          const quality = unit(response.quality, "verification quality");
          if (response.integrity !== "verified") throw new Error("verified result requires verified integrity");
          result = {
            status: "verified", selectedCheckId: candidate.id, outcomeId,
            sourceId: required(response.sourceId, "verification sourceId"),
            lineageId: required(response.lineageId, "verification lineageId"),
            evidenceRef: required(response.evidenceRef, "verification evidenceRef"),
            quality, integrity: "verified",
            observedAt: new Date(response.observedAt ?? this.clock()).toISOString()
          };
        } else {
          result = {
            status: response.status, selectedCheckId: candidate.id,
            reason: typeof response.reason === "string" && response.reason.trim()
              ? response.reason.trim() : response.status
          };
        }
      } catch (error) {
        result = {
          status: "failed", selectedCheckId: candidate.id,
          reason: error instanceof Error ? error.message : "verification executor failed"
        };
      }
    }
    const recordedAt = this.clock().toISOString();
    const recorded = {
      beliefKey, context, selectionDecision: selection.decision,
      selectedCheckId: selection.selectedCheckId,
      expectedInformationGain: selection.expectedInformationGain,
      informationGainPerCost: selection.informationGainPerCost,
      cost: candidate?.cost ?? null, ...result, recordedAt
    };
    this.#recordTrace("verification-execution", recorded);
    return structuredClone(recorded);
  }

  /**
   * Compares a bounded set of alternative explanations against explicitly
   * supplied, verified observations. This ranks hypotheses only: it never
   * mutates the current belief or treats evaluator truth as evidence.
   *
   * Each hypothesis supplies P(observed outcome | hypothesis). Priors and
   * likelihoods are explicit, context-scoped inputs; evidence lineages must
   * be independent. The comparison and its full audit inputs are journaled.
   */
  compareHypotheses({
    beliefKey, context, hypotheses, observations, minimumPosteriorMargin = 0.2
  } = {}) {
    beliefKey = required(beliefKey, "beliefKey");
    context = required(context, "context");
    minimumPosteriorMargin = unit(minimumPosteriorMargin, "minimumPosteriorMargin");
    if (!Array.isArray(hypotheses) || hypotheses.length < 2 || hypotheses.length > 8) {
      throw new TypeError("hypotheses must contain between 2 and 8 alternatives");
    }
    if (!Array.isArray(observations) || observations.length < 1 || observations.length > 100) {
      throw new TypeError("observations must contain between 1 and 100 items");
    }
    const head = this.#revisions.getCurrent(beliefKey);
    if (!head) throw new Error("belief has not been bootstrapped: " + beliefKey);
    const storedContext = head.record.metadata?.learningState?.context;
    if (storedContext && storedContext !== context) {
      throw new Error("belief context mismatch: register a separately scoped belief");
    }

    const observationIds = new Set(), lineages = new Set();
    const evidence = observations.map(item => {
      const id = required(item?.id, "observation id");
      const lineageId = required(item?.lineageId, "observation lineageId");
      if (observationIds.has(id)) throw new Error("observation IDs must be unique");
      if (lineages.has(lineageId)) throw new Error("hypothesis comparison requires independent evidence lineages");
      observationIds.add(id);
      lineages.add(lineageId);
      if (required(item.context, "observation context") !== context) throw new Error("observation context mismatch");
      if (unit(item.quality, "observation quality") < this.#minimumQuality) {
        throw new Error("hypothesis comparison requires evidence meeting the quality threshold");
      }
      if (item.integrity !== "verified") throw new Error("hypothesis comparison requires verified evidence");
      return { id, outcome: required(item.outcome, "observation outcome"), lineageId, context, quality: item.quality, integrity: item.integrity };
    });

    const ids = new Set();
    let priorMass = 0;
    const scored = hypotheses.map(hypothesis => {
      const id = required(hypothesis?.id, "hypothesis id");
      if (ids.has(id)) throw new Error("hypothesis IDs must be unique");
      ids.add(id);
      const priorProbability = unit(hypothesis.priorProbability, "hypothesis priorProbability");
      if (priorProbability <= 0) throw new Error("hypothesis priorProbability must be greater than zero");
      priorMass += priorProbability;
      if (!hypothesis.likelihoods || typeof hypothesis.likelihoods !== "object" || Array.isArray(hypothesis.likelihoods)) {
        throw new TypeError("each hypothesis requires an outcome likelihood map");
      }
      let logScore = Math.log(priorProbability);
      for (const item of evidence) {
        if (!Object.hasOwn(hypothesis.likelihoods, item.outcome)) {
          throw new Error("missing likelihood for outcome " + item.outcome + " in hypothesis " + id);
        }
        const likelihood = unit(hypothesis.likelihoods[item.outcome], "outcome likelihood");
        if (likelihood === 0) logScore = -Infinity;
        else if (Number.isFinite(logScore)) logScore += Math.log(likelihood);
      }
      return { id, priorProbability, logScore };
    });
    if (Math.abs(priorMass - 1) > 1e-9) throw new Error("hypothesis prior probabilities must sum to one");
    const maxLogScore = Math.max(...scored.map(item => item.logScore));
    if (!Number.isFinite(maxLogScore)) throw new Error("all hypotheses assign zero likelihood to the supplied evidence");
    const weights = scored.map(item => ({ ...item, weight: Math.exp(item.logScore - maxLogScore) }));
    const totalWeight = weights.reduce((sum, item) => sum + item.weight, 0);
    const ranking = weights.map(item => ({
      id: item.id, priorProbability: item.priorProbability,
      posteriorProbability: item.weight / totalWeight
    })).sort((a, b) => b.posteriorProbability - a.posteriorProbability || a.id.localeCompare(b.id));
    const margin = ranking[0].posteriorProbability - ranking[1].posteriorProbability;
    const result = {
      beliefKey, recordId: head.record.id, version: head.version, context,
      evidenceCount: evidence.length, independentLineages: evidence.length,
      decision: margin >= minimumPosteriorMargin ? "distinguished" : "ambiguous",
      selectedHypothesisId: margin >= minimumPosteriorMargin ? ranking[0].id : null,
      posteriorMargin: margin, minimumPosteriorMargin, ranking,
      evidence, hypotheses: hypotheses.map(item => ({
        id: item.id, priorProbability: item.priorProbability,
        likelihoods: Object.fromEntries(evidence.map(observation => [
          observation.outcome, item.likelihoods[observation.outcome]
        ]))
      }))
    };
    this.#recordTrace("hypothesis-comparison", result);
    return structuredClone(result);
  }

  /**
   * Evaluates one observation against its prior prediction. Low-quality,
   * unverified, duplicate-lineage or context-mismatched evidence is retained
   * as an unresolved trace and cannot revise validated knowledge.
   */
  observe({ predictionId, observation } = {}) {
    predictionId = required(predictionId, "predictionId");
    const prediction = this.#predictions.get(predictionId);
    if (!prediction) throw new Error("prediction not found or already consumed");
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
      integrity: observation.integrity, observedAt, index: observation.index ?? null
    };
    const occurredAt = new Date(observedAt).toISOString();
    const forecastBefore = this.#forecast.get(prediction.beliefKey + "::" + prediction.context) ?? prediction.probability;
    const forecastAfter = this.#predictionLearningRate * (observation.value ? 1 : 0)
      + (1 - this.#predictionLearningRate) * forecastBefore;
    const journalEvent = result => ({
      eventId: "observation:" + predictionId, eventType: "observation",
      beliefKey: prediction.beliefKey, predictionId, payload: result, occurredAt
    });
    const commitState = (result, nextPending = null, accepted = false) => {
      if (accepted) {
        const lineageSet = new Set(this.#lineages.get(prediction.beliefKey) ?? []);
        lineageSet.add(lineageId);
        this.#lineages.set(prediction.beliefKey, lineageSet);
        if (nextPending) this.#pending.set(prediction.beliefKey + "::" + prediction.context, nextPending);
        this.#forecast.set(prediction.beliefKey + "::" + prediction.context, result.forecastProbability);
        const drift = this.#recordDriftObservation(prediction, observation, occurredAt);
        result.driftSignal = drift.signal;
        result.driftChallengeOpen = drift.challengeOpen;
      }
      this.#predictions.delete(predictionId);
      this.#trace.push({ type: "observation", ...result });
      return result;
    };

    const key = prediction.beliefKey + "::" + prediction.context;
    let rejection = null;
    if (context !== prediction.context) rejection = "context-mismatch";
    else if (baseTrace.quality < this.#minimumQuality) rejection = "insufficient-quality";
    else if (baseTrace.integrity !== "verified") rejection = "integrity-not-verified";
    else if (this.#lineages.get(prediction.beliefKey)?.has(lineageId)) rejection = "dependent-evidence-lineage";
    if (rejection) {
      const result = { ...baseTrace, decision: "unresolved", reason: rejection };
      this.#revisions.appendLearningEvent(journalEvent(result));
      // Do not combine old evidence with observations after a rejected or
      // interrupted evidence interval.
      this.#pending.set(key, []);
      this.#recordDriftReset(prediction, rejection, occurredAt, observation.index ?? null);
      return commitState(result);
    }

    const current = this.#revisions.getCurrent(prediction.beliefKey);
    if (!current) throw new Error("belief head disappeared during observation");
    if (current.record.id !== prediction.recordId) {
      const result = { ...baseTrace, decision: "unresolved", reason: "stale-prediction" };
      this.#revisions.appendLearningEvent(journalEvent(result));
      this.#pending.set(key, []);
      this.#recordDriftReset(prediction, "stale-prediction", occurredAt, observation.index ?? null);
      return commitState(result);
    }

    const currentProbability = current.record.metadata?.learningState?.probability ?? prediction.probability;
    const contradicts = (observation.value ? 1 : 0) !== (currentProbability >= 0.5 ? 1 : 0);
    const pending = [...(this.#pending.get(key) ?? [])];
    const confirmationWindowCount = current.version > 1 ? this.#subsequentConfirmationWindows : 1;
    const confirmationWindowEvidenceSize = current.version > 1
      ? this.#minimumIndependentEvidence : this.#firstRevisionEvidenceWindowSize;
    const confirmationWindowSize = confirmationWindowEvidenceSize * confirmationWindowCount;
    pending.push({ ...baseTrace, predictionId, probability: observation.value ? 1 : 0, contradicts });
    while (pending.length > confirmationWindowSize) pending.shift();
    const contradictionCount = pending.filter(item => item.contradicts).length;
    const windowContradictionCounts = Array.from({ length: confirmationWindowCount }, (_, index) =>
      pending.slice(index * confirmationWindowEvidenceSize, (index + 1) * confirmationWindowEvidenceSize)
        .filter(item => item.contradicts).length
    );
    const completeWindows = pending.length === confirmationWindowSize;
    const windowContradictionThreshold = current.version > 1
      ? this.minimumContradictions : this.#firstRevisionMinimumContradictions;
    // A complete historical window is not sufficient if the newest evidence
    // has already returned to the current belief. Require a short, independent
    // tail from the same regime before either revising or reaffirming.
    const recentEvidenceWindowSize = Math.min(2, confirmationWindowEvidenceSize);
    const recentEvidence = pending.slice(-recentEvidenceWindowSize);
    const recentContradictions = recentEvidence.filter(item => item.contradicts).length;
    const recentWindowComplete = recentEvidence.length === recentEvidenceWindowSize;
    const recentRevisionMinimum = current.version > 1
      ? 1 : recentEvidenceWindowSize;
    const recentRevisionSupport = recentWindowComplete
      && recentContradictions >= recentRevisionMinimum;
    const recentReaffirmationSupport = recentWindowComplete
      && recentContradictions <= 1;
    const confirmationPassed = completeWindows
      && windowContradictionCounts.every(count => count >= windowContradictionThreshold)
      && recentRevisionSupport;
    const reaffirmationPassed = completeWindows
      && windowContradictionCounts.every(count => count <= 1)
      && recentReaffirmationSupport;
    // Persist the exact independent evidence window used by the revision gate.
    // This is diagnostic provenance only; it does not change the gate decision.
    const confirmationEvidence = pending.map(item => ({
      index: item.index, predictionId: item.predictionId, value: item.value,
      contradicts: item.contradicts, lineageId: item.lineageId, evidenceRef: item.evidenceRef
    }));

    // The initial revision uses one fresh, non-overlapping confirmation window.
    // Every later reversal requires the configured number of consecutive,
    // non-overlapping windows to reduce noise-driven oscillation.
    if (current.status === "challenged" && confirmationPassed) {
      const evidenceRefs = [...new Set(pending.map(item => item.evidenceRef))];
      const observedTotal = pending.reduce((sum, item) => sum + item.probability, 0);
      const priorProbability = currentProbability;
      const nextProbability = (this.priorWeight * priorProbability + observedTotal) / (this.priorWeight + pending.length);
      const nextRecord = {
        id: this.idFactory(),
        content: current.record.content + " [E005 revised from independent observations]",
        createdAt: this.clock().toISOString(),
        metadata: {
          ...current.record.metadata,
          learningState: {
            ...(current.record.metadata?.learningState ?? {}),
            probability: nextProbability, priorProbability, context: prediction.context
          },
          revision: { priorRecordId: current.record.id, observationCount: pending.length }
        }
      };
      const priorClassification = current.record.metadata?.classification?.record ?? {};
      const classified = {
        id: nextRecord.id, content: nextRecord.content,
        kind: current.record.kind ?? priorClassification.kind ?? "hypothesis", status: "validated",
        confidence: Math.min(0.99, Math.max(0.8, baseTrace.quality)),
        tags: current.record.tags ?? priorClassification.tags ?? [],
        provenance: { sourceType: "experiment", sourceRef: "E005-shared-learning-cycle", recordedAt: nextRecord.createdAt },
        evidenceRefs
      };
      normalizeKnowledgeRecord(classified);
      if (this.#classification.getRecord(classified.id)) {
        throw new Error("duplicate knowledge id in shared classification: " + classified.id);
      }
      nextRecord.metadata.classification = knowledgeClassificationMetadata(classified);
      const result = {
        ...baseTrace, decision: "revised", evidenceGate: "revised", probability: nextProbability,
        probabilityBefore: currentProbability, forecastProbability: forecastAfter, contradicts,
        confirmationEvidence, confirmationWindowContradictionCounts: windowContradictionCounts,
        confirmationWindowEvidenceSize, confirmationWindowsRequired: confirmationWindowCount,
        recentEvidenceWindowSize, recentEvidenceContradictionCount: recentContradictions
      };
      const committed = this.#revisions.reviseBeliefWithLearningEvent({
        beliefKey: prediction.beliefKey, expectedCurrentRecordId: current.record.id,
        newRecord: nextRecord, reason: "Repeated independent verified observations support a changed belief",
        observationRefs: pending.map(item => item.predictionId), evidenceRefs,
        evaluatorDecision: { gate: "passed", independentLineages: pending.length, contradictionCount, minimumRequired: confirmationWindowEvidenceSize, minimumContradictions: windowContradictionThreshold, confirmationWindowsRequired: confirmationWindowCount, confirmationWindowEvidenceSize, priorWeight: this.priorWeight },
        confidenceBefore: current.record.confidence ?? priorClassification.confidence, confidenceAfter: classified.confidence,
        occurredAt, learningEvent: journalEvent(result)
      });
      result.currentRecordId = committed.head.record.id;
      // The persisted record contains the normalized classification projection;
      // this in-memory projection is applied only after the durable commit.
      this.#classification.addRecord(classified);
      const lineageSet = new Set(this.#lineages.get(prediction.beliefKey) ?? []);
      lineageSet.add(lineageId);
      this.#lineages.set(prediction.beliefKey, lineageSet);
      this.#pending.set(key, []);
      this.#forecast.set(key, result.forecastProbability);
      const drift = this.#recordDriftObservation(prediction, observation, occurredAt);
      result.driftSignal = drift.signal;
      result.driftChallengeOpen = drift.challengeOpen;
      this.#predictions.delete(predictionId);
      this.#trace.push({ type: "observation", ...result });
      return result;
    }

    let decision = null;
    if (contradicts && current.status === "active") {
      decision = {
        eventType: "challenge",
        reason: "A verified independent observation conflicts with the current belief",
        observationRefs: [predictionId], evidenceRefs: [evidenceRef],
        evaluatorDecision: { gate: "challenge-only", quality: baseTrace.quality, lineageId }
      };
    } else if (current.status === "challenged" && reaffirmationPassed) {
      decision = {
        eventType: "reaffirm",
        reason: "Independent verified observations no longer support the challenge",
        observationRefs: pending.map(item => item.predictionId),
        evidenceRefs: [...new Set(pending.map(item => item.evidenceRef))],
        evaluatorDecision: { gate: "reaffirmed", independentLineages: pending.length, contradictionCount }
      };
    }

    const challengeStarted = Boolean(decision?.eventType === "challenge");
    const reaffirmed = Boolean(decision?.eventType === "reaffirm");
    const windowRejected = current.status === "challenged"
      && pending.length === confirmationWindowSize && !confirmationPassed && !reaffirmationPassed;
    const result = {
      ...baseTrace,
      decision: contradicts ? "challenge" : "retain",
      evidenceGate: challengeStarted ? "challenge-started"
        : reaffirmed ? "reaffirmed" : windowRejected ? "window-rejected" : "pending",
      contradicts,
      reason: challengeStarted ? "awaiting-independent-confirmation"
        : reaffirmed ? "challenge-not-confirmed"
        : contradicts ? "awaiting-independent-confirmation"
        : "observation-consistent-with-current-belief",
      forecastProbability: forecastAfter,
      independentObservations: pending.length,
      independentContradictions: contradictionCount,
      requiredIndependentEvidence: confirmationWindowSize,
      requiredContradictions: windowContradictionThreshold * confirmationWindowCount,
      confirmationEvidence, confirmationWindowContradictionCounts: windowContradictionCounts,
      confirmationWindowEvidenceSize, confirmationWindowsRequired: confirmationWindowCount,
      recentEvidenceWindowSize, recentEvidenceContradictionCount: recentContradictions
    };
    if (decision) {
      this.#revisions.recordDecisionWithLearningEvent({
        beliefKey: prediction.beliefKey, expectedCurrentRecordId: current.record.id,
        ...decision, confidenceBefore: current.record.confidence, occurredAt,
        learningEvent: journalEvent(result)
      });
    } else {
      this.#revisions.appendLearningEvent(journalEvent(result));
    }
    return commitState(result, challengeStarted || reaffirmed || windowRejected ? [] : pending, true);
  }

  getDriftChallenges() {
    return structuredClone([...this.#driftChallenges].map(key => {
      const [beliefKey, context] = JSON.parse(key);
      return { beliefKey, context };
    }));
  }

  getTrace() { return structuredClone(this.#trace); }

  getPendingPredictions() {
    return structuredClone([...this.#predictions.values()]);
  }
}
