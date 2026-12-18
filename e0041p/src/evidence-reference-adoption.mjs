/**
 * Adopt legacy E004.2 evidenceRefs only when their IDs resolve to registered
 * E004.3 evidence objects. Missing references are reported, never fabricated.
 */
export async function reconcileEvidenceReferences(classification, ledger, { strict = false, role = "cites" } = {}) {
  if (!classification || typeof classification.listRecords !== "function" || typeof classification.listRelations !== "function") {
    throw new Error("classification must provide listRecords and listRelations");
  }
  if (!ledger || typeof ledger.getEvidence !== "function" ||
      typeof ledger.listEvidenceForKnowledge !== "function" ||
      typeof ledger.listEvidenceForRelation !== "function" ||
      typeof ledger.linkEvidenceToKnowledge !== "function" ||
      typeof ledger.linkEvidenceToRelation !== "function") {
    throw new Error("ledger does not implement the E004.3 evidence API");
  }
  if (typeof strict !== "boolean") throw new Error("strict must be boolean");
  if (typeof role !== "string" || !role.trim()) throw new Error("role must be a non-empty string");

  const references = [];
  for (const record of classification.listRecords()) {
    for (const evidenceId of record.evidenceRefs ?? []) references.push({ ownerType: "knowledge", ownerId: record.id, evidenceId });
  }
  for (const relation of classification.listRelations()) {
    for (const evidenceId of relation.evidenceRefs ?? []) references.push({ ownerType: "relation", ownerId: relation.id, evidenceId });
  }

  const resolved = [];
  const unresolved = [];
  for (const reference of references) {
    if (ledger.getEvidence(reference.evidenceId)) resolved.push(reference);
    else unresolved.push(reference);
  }
  if (strict && unresolved.length) {
    const error = new Error("unregistered legacy evidence references: " +
      unresolved.map(item => item.ownerType + ":" + item.ownerId + "->" + item.evidenceId).join(", "));
    error.unresolved = unresolved;
    throw error;
  }

  const linked = [];
  const alreadyLinked = [];
  for (const reference of resolved) {
    const existing = reference.ownerType === "knowledge"
      ? ledger.listEvidenceForKnowledge(reference.ownerId)
      : ledger.listEvidenceForRelation(reference.ownerId);
    if (existing.some(item => item.id === reference.evidenceId)) {
      alreadyLinked.push(reference);
      continue;
    }
    if (reference.ownerType === "knowledge") {
      await ledger.linkEvidenceToKnowledge(reference.ownerId, reference.evidenceId, { role: role.trim() });
    } else {
      await ledger.linkEvidenceToRelation(reference.ownerId, reference.evidenceId, { role: role.trim() });
    }
    linked.push(reference);
  }
  return { linked, alreadyLinked, unresolved };
}
