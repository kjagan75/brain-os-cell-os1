const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const clamp = value => Math.max(0, Math.min(1, value));
const SOURCE_TYPES = new Set([
  "direct_observation", "user_input", "experiment",
  "external_reference", "primary_translation", "imported_knowledge", "system_inference"
]);

function selfReferenceReason(item, candidate) {
  const source = item.sourceRef.trim().toLocaleLowerCase();
  const identifiers = [
    candidate.provider,
    candidate.model,
    candidate.requestId,
    candidate.providerRequestId
  ].filter(nonEmpty).map(value => value.trim().toLocaleLowerCase());
  return identifiers.some(identifier => source.includes(identifier));
}

function validateEvidenceItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return "malformed_evidence";
  if (!nonEmpty(item.sourceRef) || !nonEmpty(item.sourceType)) return "missing_source_identity";
  if (!SOURCE_TYPES.has(item.sourceType)) return "unsupported_source_type";
  if (item.sourceType === "system_inference") return "system_inference_is_not_independent";
  return null;
}

/**
 * Shared P4 evidence gate.
 *
 * resolveEvidence(query, candidate) must independently discover candidate
 * sources; verifyEvidence(item, candidate, {query}) must authenticate the
 * source and judge relevance/support/contradiction; evaluateCandidate is a
 * deterministic domain evaluator.
 *
 * Provider confidence, provider citations and fluent wording are never
 * sufficient. Duplicate/self-referential sources, malformed evidence,
 * over-limit evidence, verifier errors, contradictions and failed evaluators
 * all fail closed.
 */
export function createEvidenceValidationPolicy({
  resolveEvidence,
  verifyEvidence,
  evaluateCandidate = async () => ({ status: "not_evaluated", confidence: 0 }),
  minIndependentSources = 1,
  maxEvidenceItems = 20
} = {}) {
  if (typeof resolveEvidence !== "function") throw new TypeError("resolveEvidence is required");
  if (typeof verifyEvidence !== "function") throw new TypeError("verifyEvidence is required");
  if (typeof evaluateCandidate !== "function") throw new TypeError("evaluateCandidate must be a function");
  if (!Number.isInteger(minIndependentSources) || minIndependentSources < 1 || minIndependentSources > 20) {
    throw new RangeError("minIndependentSources must be an integer from 1 to 20");
  }
  if (!Number.isInteger(maxEvidenceItems) || maxEvidenceItems < minIndependentSources || maxEvidenceItems > 100) {
    throw new RangeError("maxEvidenceItems must be an integer from minIndependentSources to 100");
  }

  return async function validateCandidate({ query, candidate } = {}) {
    if (!nonEmpty(query)) throw new TypeError("query is required");
    if (!candidate || !nonEmpty(candidate.text)) throw new TypeError("candidate.text is required");

    let supplied;
    let resolverError = null;
    try {
      supplied = await resolveEvidence({ query, candidate });
    } catch (error) {
      supplied = null;
      resolverError = error instanceof Error ? error.message : String(error);
    }
    const evidenceItems = Array.isArray(supplied) ? supplied : [];
    const rejected = [];
    const verified = [];
    const seenSources = new Set();
    const overflow = evidenceItems.length > maxEvidenceItems;
    if (overflow) {
      rejected.push({ sourceRef: null, reason: "evidence_limit_exceeded" });
    } else {
      for (const item of evidenceItems) {
        const invalidReason = validateEvidenceItem(item);
        if (invalidReason) {
          rejected.push({ sourceRef: item?.sourceRef ?? null, reason: invalidReason });
          continue;
        }
        if (selfReferenceReason(item, candidate)) {
          rejected.push({ sourceRef: item.sourceRef, reason: "not_independent" });
          continue;
        }
        const sourceKey = item.sourceRef.trim().toLocaleLowerCase();
        if (seenSources.has(sourceKey)) {
          rejected.push({ sourceRef: item.sourceRef, reason: "duplicate_source" });
          continue;
        }
        seenSources.add(sourceKey);

        let verdict;
        try {
          verdict = await verifyEvidence(item, candidate, { query });
        } catch (error) {
          rejected.push({
            sourceRef: item.sourceRef,
            reason: "verification_error",
            detail: error instanceof Error ? error.message : String(error)
          });
          continue;
        }
        if (verdict?.verified !== true || verdict?.supports !== true || verdict?.contradicts === true) {
          rejected.push({
            sourceRef: item.sourceRef,
            reason: verdict?.contradicts === true ? "contradictory" : "not_verified_or_not_supporting"
          });
          continue;
        }
        verified.push({
          sourceRef: item.sourceRef.trim(),
          sourceType: item.sourceType,
          confidence: Number.isFinite(verdict.confidence) ? clamp(verdict.confidence) : 0.5
        });
      }
    }

    let evaluation;
    try {
      evaluation = await evaluateCandidate({ query, candidate, evidence: verified });
    } catch (error) {
      evaluation = {
        status: "failed",
        confidence: 0,
        error: error instanceof Error ? error.message : String(error)
      };
    }

    const evidenceRefs = [...new Set(verified.map(item => item.sourceRef))].sort();
    const evaluatorConfidence = Number.isFinite(evaluation?.confidence)
      ? clamp(evaluation.confidence)
      : 0;
    const confidence = verified.length
      ? Math.min(evaluatorConfidence, ...verified.map(item => item.confidence))
      : 0;
    const passed = !overflow &&
      verified.length >= minIndependentSources &&
      evaluation?.status === "pass" &&
      evaluation?.contradiction !== true &&
      confidence >= 0.8;

    return {
      status: passed ? "validated" : "hypothesis",
      confidence,
      evidenceRefs: passed ? evidenceRefs : [],
      review: {
        outcome: passed ? "evidence_validated" : "insufficient_evidence",
        verifiedEvidenceCount: verified.length,
        requiredIndependentSources: minIndependentSources,
        rejectedEvidence: rejected,
        evaluatorStatus: evaluation?.status ?? "not_evaluated",
        evaluatorError: evaluation?.error ?? null,
        resolverError,
        reasons: [
          ...(resolverError ? ["independent_evidence_resolution_failed"] : []),
          ...(overflow ? ["evidence_limit_exceeded"] : []),
          ...(verified.length < minIndependentSources ? ["insufficient_independent_sources"] : []),
          ...(verified.length === 0 ? ["no_independent_supporting_evidence"] : []),
          ...(evaluation?.status !== "pass" ? ["independent_evaluation_not_passed"] : []),
          ...(evaluation?.contradiction === true ? ["contradictory_evidence"] : []),
          ...(confidence < 0.8 ? ["confidence_below_threshold"] : [])
        ]
      }
    };
  };
}
