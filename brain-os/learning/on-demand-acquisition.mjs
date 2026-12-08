import { randomUUID } from "node:crypto";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const allowedStatuses = new Set(["hypothesis", "validated"]);

function normalizeCandidate(candidate) {
  if (!candidate || typeof candidate !== "object") throw new TypeError("provider candidate is required");
  if (!nonEmpty(candidate.provider)) throw new TypeError("candidate provider is required");
  if (!nonEmpty(candidate.model)) throw new TypeError("candidate model is required");
  if (!nonEmpty(candidate.text)) throw new TypeError("candidate text is required");
  return {
    provider: candidate.provider.trim(),
    model: candidate.model.trim(),
    text: candidate.text.trim(),
    providerRequestId: nonEmpty(candidate.requestId) ? candidate.requestId : null
  };
}

/**
 * BRAIN-OS-first acquisition coordinator.
 *
 * The cognitive core supplies its existing retrieval and retention functions.
 * This module does not own a knowledge store, search index, goals or reasoning
 * engine; it coordinates a cache/memory miss with a replaceable provider.
 */
export class BrainOsOnDemandAcquisition {
  constructor({
    retrieveFromBrainOs,
    provider,
    validateCandidate = async () => ({ status: "hypothesis", confidence: 0.35, evidenceRefs: [] }),
    retainInBrainOs,
    now = () => new Date().toISOString(),
    createId = randomUUID
  } = {}) {
    if (typeof retrieveFromBrainOs !== "function") throw new TypeError("retrieveFromBrainOs is required");
    if (typeof provider?.generate !== "function") throw new TypeError("provider.generate is required");
    if (typeof validateCandidate !== "function") throw new TypeError("validateCandidate must be a function");
    if (typeof retainInBrainOs !== "function") throw new TypeError("retainInBrainOs is required");
    if (typeof now !== "function" || typeof createId !== "function") throw new TypeError("now and createId must be functions");
    this.retrieveFromBrainOs = retrieveFromBrainOs;
    this.provider = provider;
    this.validateCandidate = validateCandidate;
    this.retainInBrainOs = retainInBrainOs;
    this.now = now;
    this.createId = createId;
  }

  async answer({ query, taskContext = null, signal } = {}) {
    if (!nonEmpty(query)) throw new TypeError("query is required");
    const requestId = this.createId();
    const local = await this.retrieveFromBrainOs({ query: query.trim(), taskContext, requestId });

    // The core retrieval policy alone decides whether a record is sufficient.
    if (local?.sufficient === true && nonEmpty(local.answer)) {
      return {
        status: "answered",
        source: "brain_os",
        answer: local.answer,
        requestId,
        providerCalls: 0,
        knowledgeRef: local.knowledgeRef ?? null,
        epistemicStatus: local.epistemicStatus ?? "unknown",
        validationReview: local.validationReview ?? null
      };
    }

    let candidate;
    try {
      candidate = normalizeCandidate(await this.provider.generate({
        query: query.trim(),
        context: local?.relevantContext ?? taskContext,
        signal,
        requestId
      }));
    } catch (error) {
      return {
        status: "provider_unavailable",
        source: "none",
        answer: null,
        requestId,
        providerCalls: 1,
        error: error instanceof Error ? error.message : String(error)
      };
    }

    let review;
    try {
      review = await this.validateCandidate({ query: query.trim(), candidate, local, requestId });
    } catch (error) {
      review = {
        status: "hypothesis",
        confidence: 0,
        evidenceRefs: [],
        reviewError: error instanceof Error ? error.message : String(error)
      };
    }

    const epistemicStatus = allowedStatuses.has(review?.status) ? review.status : "hypothesis";
    const confidence = Number.isFinite(review?.confidence)
      ? Math.max(0, Math.min(1, review.confidence))
      : 0.35;
    const evidenceRefs = Array.isArray(review?.evidenceRefs)
      ? [...new Set(review.evidenceRefs.filter(nonEmpty))]
      : [];
    // A validated claim must have evidence. Otherwise it remains a hypothesis.
    const retainedStatus = epistemicStatus === "validated" && evidenceRefs.length > 0
      ? "validated"
      : "hypothesis";

    const knowledgeCandidate = {
      id: this.createId(),
      content: JSON.stringify({ query: query.trim(), answer: candidate.text, provider: candidate.provider, model: candidate.model, taskContext }),
      query: query.trim(),
      answer: candidate.text,
      taskContext,
      kind: "hypothesis",
      status: retainedStatus,
      confidence,
      tags: ["external-model", candidate.provider, `model:${candidate.model}`],
      provenance: {
        sourceType: "external_reference",
        sourceRef: `${candidate.provider}:${candidate.model}:${candidate.providerRequestId ?? requestId}`,
        recordedAt: this.now()
      },
      evidenceRefs,
      validationReview: review?.review ?? null,
      provider: candidate.provider,
      model: candidate.model,
      requestId
    };

    let retention;
    try {
      retention = await this.retainInBrainOs(knowledgeCandidate);
    } catch (error) {
      retention = {
        stored: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }

    return {
      status: "answered",
      source: "external_model",
      answer: candidate.text,
      requestId,
      providerCalls: 1,
      provider: candidate.provider,
      model: candidate.model,
      epistemicStatus: retainedStatus,
      confidence,
      evidenceRefs,
      validationReview: review?.review ?? null,
      retention
    };
  }
}
