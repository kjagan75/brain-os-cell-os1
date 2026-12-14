import { toBrainOsKnowledgeRecords } from "./brain-os-knowledge-adapter.mjs";
import { normaliseAlignmentRecord, normaliseLanguageRecord } from "./language-learning-record.mjs";

/**
 * Persist one language unit and its claim-level knowledge items into the shared
 * E004.1P SQLite store. No language-specific database is created.
 */
export async function persistLanguageRecord(input, store) {
  if (!store || typeof store.addMany !== "function") {
    throw new TypeError("an open shared BRAIN-OS knowledge store is required");
  }
  const record = normaliseLanguageRecord(input);
  const claims = toBrainOsKnowledgeRecords(record);
  const unitId = `language-unit:${record.recordId}`;
  const unit = {
    id: unitId,
    content: JSON.stringify({
      recordId: record.recordId,
      language: record.language,
      unitType: record.unitType,
      register: record.register,
      surface: record.surface,
      normalised: record.normalised,
      lemma: record.lemma ?? null
    }),
    metadata: {
      kind: "concept",
      status: record.reviewStatus === "approved" && record.claims.every(claim => claim.evidenceRefs.length > 0)
        ? "validated" : "hypothesis",
      confidence: Math.min(...record.claims.map(claim => claim.confidence)),
      tags: [`language:${record.language}`, `unit:${record.unitType}`, `register:${record.register}`],
      provenance: {
        sourceType: "imported_knowledge",
        sourceRef: `${record.provenance.sourceId}#${record.provenance.locator}`,
        recordedAt: record.provenance.recordedAt
      },
      evidenceRefs: [...new Set(record.claims.flatMap(claim => claim.evidenceRefs))].sort()
    }
  };
  const rows = [
    unit,
    ...claims.map(claim => ({
      id: claim.id,
      content: claim.content,
      metadata: {
        kind: claim.kind,
        status: claim.status,
        confidence: claim.confidence,
        tags: claim.tags,
        provenance: claim.provenance,
        evidenceRefs: claim.evidenceRefs
      }
    }))
  ];
  const persisted = await store.addMany(rows);
  return { unit: persisted[0], claims: persisted.slice(1) };
}

/**
 * Persist a directional source-language -> target-language alignment as a
 * proposed edge in the shared graph. Approval requires a separate evidence-
 * backed relation review; an alignment's review label alone cannot validate it.
 */
export async function persistLanguageAlignment(input, store) {
  if (!store || typeof store.addRelation !== "function") {
    throw new TypeError("an open shared BRAIN-OS knowledge store is required");
  }
  const alignment = normaliseAlignmentRecord(input);
  const relation = {
    id: `language-alignment:${alignment.alignmentId}`,
    from: `language-unit:${alignment.source.recordId}`,
    to: `language-unit:${alignment.target.recordId}`,
    type: "translates_to",
    status: "proposed",
    confidence: alignment.confidence,
    provenance: {
      sourceType: "imported_knowledge",
      sourceRef: `${alignment.provenance.sourceId}#${alignment.provenance.locator}`,
      recordedAt: alignment.provenance.recordedAt
    },
    evidenceRefs: []
  };
  return store.addRelation(relation);
}
