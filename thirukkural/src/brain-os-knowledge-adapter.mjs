import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";
import { normaliseLanguageRecord } from "./language-learning-record.mjs";

const claimKind = type => {
  if (["grammar", "grammar-rule", "morphology", "syntax", "phonology"].includes(type)) return "rule";
  if (["entity"].includes(type)) return "entity";
  return "concept";
};

function epistemicStatus(reviewStatus, evidenceRefs) {
  if (reviewStatus === "approved" && evidenceRefs.length > 0) return "validated";
  if (reviewStatus === "rejected" && evidenceRefs.length > 0) return "refuted";
  // A review label alone is not evidence that a claim is true.
  return "hypothesis";
}

/**
 * Adapt a language record into E004.2B's shared knowledge-classification model.
 * One BRAIN-OS knowledge item is emitted per claim so claim-level confidence and
 * evidence remain independent. This is a classification adapter, not a learner.
 */
export function toBrainOsKnowledgeRecords(input) {
  const record = normaliseLanguageRecord(input);
  return record.claims.map(claim => {
    const evidenceRefs = [...claim.evidenceRefs].sort();
    const status = epistemicStatus(record.reviewStatus, evidenceRefs);
    const payload = {
      language: record.language,
      unitType: record.unitType,
      register: record.register,
      surface: record.surface,
      normalised: record.normalised,
      lemma: record.lemma ?? null,
      claim: {
        id: claim.claimId,
        type: claim.type,
        value: claim.value,
        confidence: claim.confidence,
        evidenceRefs
      },
      provenance: record.provenance,
      reviewStatus: record.reviewStatus
    };
    return normalizeKnowledgeRecord({
      id: `language:${record.recordId}:${claim.claimId}`,
      content: JSON.stringify(payload),
      kind: claimKind(claim.type),
      status,
      confidence: claim.confidence,
      tags: [
        `language:${record.language}`,
        `unit:${record.unitType}`,
        `register:${record.register}`,
        `review:${record.reviewStatus}`,
        `licence:${record.provenance.licence}`
      ],
      provenance: {
        sourceType: "imported_knowledge",
        sourceRef: `${record.provenance.sourceId}#${record.provenance.locator}`,
        recordedAt: record.provenance.recordedAt
      },
      evidenceRefs
    });
  });
}
