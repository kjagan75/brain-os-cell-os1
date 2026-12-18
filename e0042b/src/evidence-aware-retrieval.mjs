/**
 * E004.4.2 evidence-aware retrieval decorator.
 *
 * Retrieval remains lexical/relational. This layer reports whether each
 * referenced evidence object exists, is linked to its owner, and matches its
 * stored SHA-256 digest. It does not authenticate sources or establish truth.
 */
function evidenceAssessment(ledger, ownerType, ownerId, evidenceRefs) {
  const linkedRows = ownerType === "knowledge"
    ? ledger.listEvidenceForKnowledge(ownerId)
    : ledger.listEvidenceForRelation(ownerId);
  const linkedIds = new Set(linkedRows.map(item => item.id));
  const evidence = evidenceRefs.map(id => {
    const item = ledger.getEvidence(id);
    if (!item) {
      return { id, status: "unregistered", linked: false, integrity: "not_checked", sourceType: null, sourceRef: null, sha256: null };
    }
    const integrity = ledger.verifyEvidence(id);
    const linked = linkedIds.has(id);
    const status = !integrity.verified ? "integrity_mismatch" : linked ? "verified_linked" : "registered_unlinked";
    return {
      id, status, linked, integrity: integrity.verified ? "matches_stored_digest" : "digest_mismatch",
      sourceType: item.sourceType, sourceRef: item.sourceRef, sha256: item.sha256,
      capturedAt: item.capturedAt, recordedAt: item.recordedAt, mediaType: item.mediaType
    };
  });
  return {
    evidence,
    evidenceStatus: evidence.length === 0 ? "no_references" :
      evidence.every(item => item.status === "verified_linked") ? "all_verified_linked" :
      evidence.some(item => item.status === "integrity_mismatch") ? "integrity_mismatch" :
      evidence.some(item => item.status === "unregistered") ? "unregistered_references" : "registered_but_unlinked"
  };
}

/**
 * Decorates the E004.4.1 SQLiteKnowledgeRetrieval result with E004.3 ledger
 * assessments. Missing/unlinked/mismatching evidence is surfaced, never
 * silently treated as verified and never used to hide a knowledge match.
 */
export class EvidenceAwareKnowledgeRetrieval {
  #retrieval;
  #ledger;

  constructor({ retrieval, ledger } = {}) {
    if (!retrieval || typeof retrieval.search !== "function" ||
        typeof retrieval.getRecord !== "function" || typeof retrieval.listRecords !== "function") {
      throw new Error("retrieval must implement the E004.4.1 retrieval API");
    }
    if (!ledger || typeof ledger.getEvidence !== "function" ||
        typeof ledger.verifyEvidence !== "function" ||
        typeof ledger.listEvidenceForKnowledge !== "function" ||
        typeof ledger.listEvidenceForRelation !== "function") {
      throw new Error("ledger must implement the E004.3 evidence ledger API");
    }
    this.#retrieval = retrieval;
    this.#ledger = ledger;
  }

  assessRecord(record) {
    if (!record || typeof record.id !== "string" || !Array.isArray(record.evidenceRefs)) {
      throw new Error("record must include an id and evidenceRefs array");
    }
    return { ...structuredClone(record), ...evidenceAssessment(this.#ledger, "knowledge", record.id, record.evidenceRefs) };
  }

  assessRelationPath(path) {
    if (!Array.isArray(path)) throw new Error("relation path must be an array");
    return path.map(edge => ({
      ...structuredClone(edge),
      ...evidenceAssessment(this.#ledger, "relation", edge.id, edge.evidenceRefs ?? [])
    }));
  }

  search(query, options) {
    const result = this.#retrieval.search(query, options);
    const directMatches = result.directMatches.map(item => ({
      ...item, record: this.assessRecord(item.record)
    }));
    const related = result.related.map(item => ({
      ...item,
      record: this.assessRecord(item.record),
      path: this.assessRelationPath(item.path)
    }));
    const allAssessments = [
      ...directMatches.map(item => item.record),
      ...related.map(item => item.record),
      ...related.flatMap(item => item.path)
    ];
    const evidenceSummary = {
      assessedItems: allAssessments.length,
      allVerifiedLinked: allAssessments.filter(item => item.evidenceStatus === "all_verified_linked").length,
      unregisteredReferences: allAssessments.filter(item => item.evidenceStatus === "unregistered_references").length,
      registeredButUnlinked: allAssessments.filter(item => item.evidenceStatus === "registered_but_unlinked").length,
      integrityMismatches: allAssessments.filter(item => item.evidenceStatus === "integrity_mismatch").length,
      withoutReferences: allAssessments.filter(item => item.evidenceStatus === "no_references").length
    };
    return {
      ...result, directMatches, related, evidenceSummary,
      evidenceSemantics: "Digest matching checks stored-content consistency only; it does not authenticate source identity, origin, completeness, or truth."
    };
  }
}
