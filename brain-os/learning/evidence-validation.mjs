const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const clamp = value => Math.max(0, Math.min(1, value));

function isIndependentEvidence(item, candidate) {
  if (!item || typeof item !== "object") return false;
  if (!nonEmpty(item.sourceRef) || !nonEmpty(item.sourceType)) return false;
  const source = item.sourceRef.trim().toLocaleLowerCase();
  const provider = String(candidate.provider ?? "").trim().toLocaleLowerCase();
  const model = String(candidate.model ?? "").trim().toLocaleLowerCase();
  // A model cannot validate its own answer by citing itself or its own request.
  if (provider && source.includes(provider)) return false;
  if (model && source.includes(model)) return false;
  if (item.sourceType === "system_inference") return false;
  return true;
}

/**
 * Evidence gate shared by every BRAIN-OS domain.
 *
 * resolveEvidence(query, candidate) returns candidate evidence items.
 * verifyEvidence(item, candidate) independently checks source authenticity,
 * relevance and whether the source supports or contradicts the candidate.
 * evaluateCandidate(query, candidate, evidence) is an optional domain-aware
 * deterministic evaluator (e.g. exact benchmark/reference comparison).
 *
 * The model's own confidence, citations or fluent wording are never sufficient
 * to promote a candidate. Missing, unverifiable, contradictory or merely
 * self-referential evidence leaves it as a hypothesis.
 */
export function createEvidenceValidationPolicy({
  resolveEvidence,
  verifyEvidence,
  evaluateCandidate = async () => ({ status: "not_evaluated", confidence: 0 })
} = {}) {
  if (typeof resolveEvidence !== "function") throw new TypeError("resolveEvidence is required");
  if (typeof verifyEvidence !== "function") throw new TypeError("verifyEvidence is required");
  if (typeof evaluateCandidate !== "function") throw new TypeError("evaluateCandidate must be a function");

  return async function validateCandidate({ query, candidate } = {}) {
    if (!nonEmpty(query)) throw new TypeError("query is required");
    if (!candidate || !nonEmpty(candidate.text)) throw new TypeError("candidate.text is required");

    const supplied = await resolveEvidence({ query, candidate });
    const evidenceItems = Array.isArray(supplied) ? supplied : [];
    const verified = [];
    const rejected = [];

    for (const item of evidenceItems) {
      if (!isIndependentEvidence(item, candidate)) {
        rejected.push({ sourceRef: item?.sourceRef ?? null, reason: "not_independent" });
        continue;
      }
      let verdict;
      try {
        verdict = await verifyEvidence(item, candidate);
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
    // Confidence is bounded by the weakest independent evidence item; an
    // evaluator cannot inflate weak source evidence with a high score.
    const confidence = verified.length
      ? Math.min(evaluatorConfidence, ...verified.map(item => item.confidence))
      : 0;

    const passed = verified.length > 0 &&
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
        rejectedEvidence: rejected,
        evaluatorStatus: evaluation?.status ?? "not_evaluated",
        evaluatorError: evaluation?.error ?? null,
        reasons: [
          ...(verified.length === 0 ? ["no_independent_supporting_evidence"] : []),
          ...(evaluation?.status !== "pass" ? ["independent_evaluation_not_passed"] : []),
          ...(evaluation?.contradiction === true ? ["contradictory_evidence"] : []),
          ...(confidence < 0.8 ? ["confidence_below_threshold"] : [])
        ]
      }
    };
  };
}
