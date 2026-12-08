import { isIP } from "node:net";
import { createEvidenceValidationPolicy } from "./evidence-validation.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const clamp = value => Math.max(0, Math.min(1, value));
const HASH = /^[a-f0-9]{64}$/i;
const MAX_SOURCES = 30;

function parseTimestamp(value) {
  if (!nonEmpty(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function safeSourceUrl(value) {
  if (!nonEmpty(value) || value.length > 4096) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      Boolean(url.hostname) && !isIP(url.hostname) && !url.hostname.endsWith(".local") &&
      !url.hostname.endsWith(".internal") && url.hostname !== "localhost";
  } catch {
    return false;
  }
}

function validateSourceShape(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return "malformed_evidence";
  if (!nonEmpty(item.sourceRef) || !safeSourceUrl(item.canonicalUrl)) return "invalid_source_identity";
  if (!nonEmpty(item.publisherId) || !nonEmpty(item.lineageId) || !nonEmpty(item.independenceKey)) {
    return "missing_source_lineage";
  }
  if (!nonEmpty(item.publisher)) return "missing_publisher";
  if (!HASH.test(item.contentHash ?? "")) return "missing_or_invalid_content_hash";
  if (!nonEmpty(item.claimSpan?.text) || !Number.isInteger(item.claimSpan?.start) ||
      !Number.isInteger(item.claimSpan?.end) || item.claimSpan.start < 0 ||
      item.claimSpan.end <= item.claimSpan.start ||
      item.claimSpan.end - item.claimSpan.start !== item.claimSpan.text.length) {
    return "missing_or_invalid_claim_span";
  }
  if (!nonEmpty(item.publishedAt) || parseTimestamp(item.publishedAt) === null) return "missing_or_invalid_publication_time";
  if (!nonEmpty(item.retrievedAt) || parseTimestamp(item.retrievedAt) === null) return "missing_or_invalid_retrieval_time";
  return null;
}

/**
 * A1.4 claim-level web evidence gate.
 *
 * The resolver must independently discover and fetch candidate evidence. The
 * verifier must authenticate the publisher, check content integrity, confirm
 * that the exact claim span is relevant, and return support/contradiction.
 * This policy enforces metadata, freshness, lineage independence, confidence
 * and fail-closed conflict handling. Domain truth still requires an explicit
 * deterministic or otherwise independent evaluateClaim implementation.
 *
 * No output is persisted. Promotion remains the responsibility of the shared
 * controlled-learning lifecycle after its own authorisation.
 */
export function createWebClaimValidationPolicy({
  resolveEvidence,
  verifyEvidence,
  evaluateClaim = async () => ({ status: "not_evaluated", confidence: 0 }),
  minIndependentSources = 2,
  maxEvidenceItems = 12,
  maxAgeDays = 365,
  now = () => new Date().toISOString(),
  minimumConfidence = 0.8
} = {}) {
  if (typeof resolveEvidence !== "function") throw new TypeError("resolveEvidence is required");
  if (typeof verifyEvidence !== "function") throw new TypeError("verifyEvidence is required");
  if (typeof evaluateClaim !== "function" || typeof now !== "function") throw new TypeError("evaluateClaim and now must be functions");
  if (!Number.isInteger(minIndependentSources) || minIndependentSources < 2 || minIndependentSources > 10) {
    throw new RangeError("minIndependentSources must be an integer from 2 to 10");
  }
  if (!Number.isInteger(maxEvidenceItems) || maxEvidenceItems < minIndependentSources || maxEvidenceItems > MAX_SOURCES) {
    throw new RangeError("maxEvidenceItems must be between minIndependentSources and 30");
  }
  if (!Number.isFinite(maxAgeDays) || maxAgeDays <= 0 || maxAgeDays > 36500) throw new RangeError("maxAgeDays must be positive and at most 36500");
  if (!Number.isFinite(minimumConfidence) || minimumConfidence < 0.8 || minimumConfidence > 1) {
    throw new RangeError("minimumConfidence must be between 0.8 and 1");
  }

  return async function validateWebClaim({ query, claim, candidate } = {}) {
    const proposedClaim = claim ?? candidate;
    if (!nonEmpty(query)) throw new TypeError("query is required");
    if (!proposedClaim || typeof proposedClaim !== "object" || Array.isArray(proposedClaim) || !nonEmpty(proposedClaim.text)) {
      throw new TypeError("claim.text is required");
    }
    const nowMs = parseTimestamp(now());
    if (nowMs === null) throw new TypeError("now must return a valid timestamp");

    let resolved;
    let resolverError = null;
    try {
      resolved = await resolveEvidence({ query, claim: proposedClaim, candidate: proposedClaim });
    } catch (error) {
      resolverError = error instanceof Error ? error.message : String(error);
      resolved = null;
    }
    const items = Array.isArray(resolved) ? resolved : [];
    const rejected = [];
    const verified = [];
    const seenLineages = new Set();
    const seenIndependence = new Set();
    const overflow = items.length > maxEvidenceItems;
    const maxAgeMs = maxAgeDays * 86_400_000;

    if (overflow) {
      rejected.push({ sourceRef: null, reason: "evidence_limit_exceeded" });
    } else {
      for (const item of items) {
        const shapeError = validateSourceShape(item);
        if (shapeError) {
          rejected.push({ sourceRef: item?.sourceRef ?? null, reason: shapeError });
          continue;
        }
        const publishedMs = parseTimestamp(item.publishedAt);
        const retrievedMs = parseTimestamp(item.retrievedAt);
        if (publishedMs > nowMs + 86_400_000 || retrievedMs > nowMs + 86_400_000) {
          rejected.push({ sourceRef: item.sourceRef, reason: "future_dated_evidence" });
          continue;
        }
        if (nowMs - publishedMs > maxAgeMs || nowMs - retrievedMs > maxAgeMs) {
          rejected.push({ sourceRef: item.sourceRef, reason: "stale_evidence" });
          continue;
        }
        const lineage = item.lineageId.trim().toLocaleLowerCase();
        const independence = item.independenceKey.trim().toLocaleLowerCase();
        if (seenLineages.has(lineage) || seenIndependence.has(independence)) {
          rejected.push({ sourceRef: item.sourceRef, reason: "not_independent_source_lineage" });
          continue;
        }
        seenLineages.add(lineage);
        seenIndependence.add(independence);

        let verdict;
        try {
          verdict = await verifyEvidence(item, proposedClaim, { query });
        } catch (error) {
          rejected.push({
            sourceRef: item.sourceRef,
            reason: "verification_error",
            detail: error instanceof Error ? error.message : String(error)
          });
          continue;
        }
        const checksPassed = verdict?.authenticated === true &&
          verdict?.integrityVerified === true &&
          verdict?.claimRelevant === true &&
          verdict?.verified === true;
        if (!checksPassed) {
          rejected.push({ sourceRef: item.sourceRef, reason: "source_or_claim_verification_failed" });
          continue;
        }
        if (verdict?.contradicts === true) {
          verified.push({
            sourceRef: item.sourceRef,
            publisher: item.publisher,
            canonicalUrl: item.canonicalUrl,
            claimSpan: { ...item.claimSpan },
            lineageId: item.lineageId,
            independenceKey: item.independenceKey,
            supports: false,
            contradicts: true,
            confidence: Number.isFinite(verdict.confidence) ? clamp(verdict.confidence) : 0
          });
          continue;
        }
        if (verdict?.supports !== true) {
          rejected.push({ sourceRef: item.sourceRef, reason: "claim_not_supported" });
          continue;
        }
        verified.push({
          sourceRef: item.sourceRef,
          publisher: item.publisher,
          canonicalUrl: item.canonicalUrl,
          claimSpan: { ...item.claimSpan },
          lineageId: item.lineageId,
          independenceKey: item.independenceKey,
          supports: true,
          contradicts: false,
          confidence: Number.isFinite(verdict.confidence) ? clamp(verdict.confidence) : 0
        });
      }
    }

    const contradictions = verified.filter(item => item.contradicts);
    const supporters = verified.filter(item => item.supports);
    let evaluation;
    const sharedEvidenceGate = createEvidenceValidationPolicy({
      resolveEvidence: async () => supporters.map(item => ({
        sourceRef: item.sourceRef,
        sourceType: "external_reference",
        confidence: item.confidence
      })),
      verifyEvidence: async item => ({
        verified: true,
        supports: true,
        confidence: item.confidence
      }),
      evaluateCandidate: async () => {
        try {
          evaluation = await evaluateClaim({ query, claim: proposedClaim, evidence: supporters });
          return evaluation;
        } catch (error) {
          evaluation = {
            status: "failed",
            confidence: 0,
            error: error instanceof Error ? error.message : String(error)
          };
          return evaluation;
        }
      },
      minIndependentSources,
      maxEvidenceItems
    });
    const sharedGateResult = await sharedEvidenceGate({ query, candidate: { text: proposedClaim.text } });
    const independentCount = new Set(supporters.map(item => item.independenceKey.toLocaleLowerCase())).size;
    const confidence = sharedGateResult.confidence;
    const passed = !overflow && contradictions.length === 0 && sharedGateResult.status === "validated";

    const reasons = [
      ...(resolverError ? ["independent_evidence_resolution_failed"] : []),
      ...(overflow ? ["evidence_limit_exceeded"] : []),
      ...(contradictions.length ? ["credible_contradictory_evidence"] : []),
      ...sharedGateResult.review.reasons,
      ...(evaluation?.status !== "pass" ? ["domain_evaluation_not_passed"] : []),
      ...(evaluation?.contradiction === true ? ["domain_evaluation_found_contradiction"] : [])
    ];

    return {
      status: passed ? "validated" : "hypothesis",
      confidence,
      evidenceRefs: passed ? sharedGateResult.evidenceRefs : [],
      claimEvidence: passed ? supporters.map(item => ({
        sourceRef: item.sourceRef,
        publisher: item.publisher,
        canonicalUrl: item.canonicalUrl,
        claimSpan: item.claimSpan
      })) : [],
      review: {
        outcome: passed ? "claim_evidence_validated" : "insufficient_or_conflicting_claim_evidence",
        verifiedSupportingSources: supporters.length,
        independentSourceLineages: independentCount,
        verifiedContradictions: contradictions.length,
        requiredIndependentSources: minIndependentSources,
        rejectedEvidence: rejected,
        evaluatorStatus: evaluation?.status ?? "not_evaluated",
        evaluatorError: evaluation?.error ?? null,
        resolverError,
        reasons: [...new Set(reasons)]
      }
    };
  };
}
