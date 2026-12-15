const STANCES = new Set(["supports", "contradicts", "contextual", "unknown"]);

function freezeDeep(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidIsoDateTime(value) {
  if (typeof value !== "string" ||
      !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,9})?(?:Z|[+-]\\d{2}:\\d{2})$/u.test(value)) {
    return false;
  }
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const calendarDate = new Date(0);
  calendarDate.setUTCHours(0, 0, 0, 0);
  calendarDate.setUTCFullYear(year, month - 1, day);
  if (calendarDate.getUTCFullYear() !== year ||
      calendarDate.getUTCMonth() !== month - 1 ||
      calendarDate.getUTCDate() !== day) return false;
  const time = Date.parse(value);
  return Number.isFinite(time);
}

function assertGroundingResult(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("NLCI-004 grounding result is required");
  }
  if (value.schemaVersion !== 1 || value.capability !== "NLCI-004") {
    throw new Error("unsupported NLCI-004 grounding contract");
  }
  if (!nonEmpty(value.sourceRecordId) || !/^[a-f0-9]{64}$/u.test(value.sourceTextSha256 ?? "")) {
    throw new Error("grounding source identity or SHA-256 is invalid");
  }
  if (value.offsetUnit !== "utf16_code_units" || !Array.isArray(value.sentences)) {
    throw new Error("grounding sentence structure is invalid");
  }
  for (const sentence of value.sentences) {
    if (!sentence || !Array.isArray(sentence.clauses)) throw new Error("grounding clause structure is invalid");
    for (const clause of sentence.clauses) {
      if (!clause || !Array.isArray(clause.mentions)) throw new Error("grounding mention structure is invalid");
      for (const mention of clause.mentions) {
        if (!mention || !nonEmpty(mention.mentionId) || !nonEmpty(mention.status) ||
            !Array.isArray(mention.candidates)) throw new Error("grounding mention contract is invalid");
        for (const candidate of mention.candidates) {
          if (!candidate || !nonEmpty(candidate.knowledgeId) ||
              !Array.isArray(candidate.evidenceRefs) ||
              !nonEmpty(candidate.epistemicStatus)) {
            throw new Error("grounding candidate contract is invalid");
          }
          if (candidate.evidenceRefs.some(ref => !nonEmpty(ref))) {
            throw new Error("grounding evidence references must be non-empty strings");
          }
          if (new Set(candidate.evidenceRefs).size !== candidate.evidenceRefs.length) {
            throw new Error("grounding evidence references must not contain duplicates");
          }
        }
      }
    }
  }
}

function snapshotEvidence(evidenceSource) {
  if (!evidenceSource || typeof evidenceSource.listEvidence !== "function") {
    throw new TypeError("evidenceSource must expose read-only listEvidence()");
  }
  const evidence = evidenceSource.listEvidence();
  if (!Array.isArray(evidence)) throw new Error("evidenceSource.listEvidence() must return an array");
  const ids = new Set();
  return evidence.map(item => {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        !nonEmpty(item.id) || !nonEmpty(item.knowledgeId) ||
        !STANCES.has(item.stance) || !nonEmpty(item.sourceType) ||
        !nonEmpty(item.sourceRef) || !nonEmpty(item.recordedAt) ||
        !Number.isFinite(Date.parse(item.recordedAt))) {
      throw new Error("evidence source contains a malformed evidence record");
    }
    const parsed = new Date(item.recordedAt);
    if (!/^\d{4}-\d{2}-\d{2}T/u.test(item.recordedAt) || !Number.isFinite(parsed.getTime())) {
      throw new Error("evidence recordedAt must be an ISO-8601 timestamp");
    }
    if (ids.has(item.id)) throw new Error("evidence source contains duplicate evidence IDs");
    ids.add(item.id);
    return {
      id: item.id,
      knowledgeId: item.knowledgeId,
      stance: item.stance,
      sourceType: item.sourceType,
      sourceRef: item.sourceRef,
      recordedAt: parsed.toISOString()
    };
  });
}

function assessCandidate(candidate, evidenceById) {
  const resolved = [];
  const missingEvidenceRefs = [];
  const targetMismatches = [];

  for (const ref of candidate.evidenceRefs) {
    const evidence = evidenceById.get(ref);
    if (!evidence) {
      missingEvidenceRefs.push(ref);
    } else if (evidence.knowledgeId !== candidate.knowledgeId) {
      targetMismatches.push({
        evidenceId: evidence.id,
        expectedKnowledgeId: candidate.knowledgeId,
        actualKnowledgeId: evidence.knowledgeId
      });
    } else {
      resolved.push(evidence);
    }
  }

  const stanceCounts = { supports: 0, contradicts: 0, contextual: 0, unknown: 0 };
  const sourceTypeCounts = new Map();
  const sourceRefs = new Set();
  for (const evidence of resolved) {
    stanceCounts[evidence.stance]++;
    sourceTypeCounts.set(evidence.sourceType, (sourceTypeCounts.get(evidence.sourceType) ?? 0) + 1);
    sourceRefs.add(evidence.sourceRef);
  }

  let declaredStanceStatus;
  if (resolved.length === 0) declaredStanceStatus = "no_resolved_evidence";
  else if (stanceCounts.supports > 0 && stanceCounts.contradicts > 0) declaredStanceStatus = "mixed_declared_stances";
  else if (stanceCounts.supports > 0 && stanceCounts.contradicts === 0 && stanceCounts.contextual === 0 && stanceCounts.unknown === 0) declaredStanceStatus = "support_only_metadata";
  else if (stanceCounts.contradicts > 0 && stanceCounts.supports === 0 && stanceCounts.contextual === 0 && stanceCounts.unknown === 0) declaredStanceStatus = "contradiction_only_metadata";
  else if (stanceCounts.contextual > 0 && stanceCounts.supports === 0 && stanceCounts.contradicts === 0 && stanceCounts.unknown === 0) declaredStanceStatus = "context_only_metadata";
  else declaredStanceStatus = "unknown_stance_metadata";

  let metadataStatus;
  if (candidate.evidenceRefs.length === 0) metadataStatus = "no_evidence_references";
  else if (resolved.length === 0 && targetMismatches.length > 0 && missingEvidenceRefs.length === 0) metadataStatus = "target_mismatch_only";
  else if (resolved.length === 0) metadataStatus = "unresolved_evidence_references";
  else if (missingEvidenceRefs.length > 0 || targetMismatches.length > 0) metadataStatus = "partially_resolved_evidence_references";
  else metadataStatus = declaredStanceStatus;

  return {
    knowledgeId: candidate.knowledgeId,
    epistemicStatus: candidate.epistemicStatus,
    evidenceRefs: [...candidate.evidenceRefs],
    metadataStatus,
    declaredStanceStatus,
    resolvedEvidence: resolved,
    missingEvidenceRefs,
    targetMismatches,
    stanceCounts,
    sourceTypeCounts: Object.fromEntries([...sourceTypeCounts.entries()].sort(([a], [b]) => a.localeCompare(b))),
    distinctProvenanceReferenceCount: sourceRefs.size,
    sourceDiversityMeaning: "descriptive_metadata_only_not_independence_or_credibility"
  };
}

/**
 * Assess evidence-reference availability and source-declared metadata only.
 * Does not inspect evidence text, judge relevance, or determine truth.
 */
export function assessNLCIEvidence(groundingResult, evidenceSource) {
  assertGroundingResult(groundingResult);
  const evidence = snapshotEvidence(evidenceSource);
  const evidenceById = new Map(evidence.map(item => [item.id, item]));
  const sentences = groundingResult.sentences.map(sentence => ({
    index: sentence.index,
    clauses: sentence.clauses.map(clause => ({
      clauseId: clause.clauseId,
      mentions: clause.mentions.map(mention => ({
        mentionId: mention.mentionId,
        text: mention.text,
        status: mention.status,
        reason: mention.reason ?? null,
        candidates: mention.candidates.map(candidate => ({
          groundingCandidateStatus: mention.status,
          assessment: assessCandidate(candidate, evidenceById)
        }))
      }))
    }))
  }));

  return freezeDeep({
    schemaVersion: 1,
    capability: "NLCI-005",
    sourceCapability: "NLCI-004",
    sourceRecordId: groundingResult.sourceRecordId,
    sourceTextSha256: groundingResult.sourceTextSha256,
    offsetUnit: "utf16_code_units",
    method: "exact_evidence_reference_metadata_assessment",
    policy: {
      evidenceTextInspected: false,
      infersEvidenceStance: false,
      judgesSemanticRelevance: false,
      computesTruthOrConfidence: false,
      writesKnowledge: false,
      changesEpistemicStatus: false
    },
    sentences
  });
}
