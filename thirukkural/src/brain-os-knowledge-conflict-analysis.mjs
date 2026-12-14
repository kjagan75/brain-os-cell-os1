const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

/**
 * Derive conflict reports from the shared E004 relationship store.
 * Alternative targets are considered competing only when the caller
 * explicitly declares that relation type mutually exclusive in context.
 * This prevents synonyms or multiple senses being treated as errors.
 * This function is read-only and never selects a winner or changes state.
 */
export function analyseKnowledgeConflicts({ knowledgeStore, exclusiveRelationTypes = [] } = {}) {
  if (!knowledgeStore || typeof knowledgeStore.listRelations !== "function") {
    throw new TypeError("shared E004 knowledgeStore.listRelations is required");
  }
  if (!Array.isArray(exclusiveRelationTypes) || exclusiveRelationTypes.some(type => !nonEmpty(type))) {
    throw new TypeError("exclusiveRelationTypes must be an array of non-empty relation types");
  }
  const exclusiveTypes = [...new Set(exclusiveRelationTypes.map(type => type.trim()))].sort();
  const relations = knowledgeStore.listRelations();
  if (!Array.isArray(relations)) throw new TypeError("knowledgeStore.listRelations must return an array");

  const active = relations.filter(relation => relation && relation.status !== "rejected");
  const groups = new Map();
  for (const relation of active) {
    if (!exclusiveTypes.includes(relation.type)) continue;
    const key = JSON.stringify([relation.type, relation.from]);
    if (!groups.has(key)) groups.set(key, { type: relation.type, subjectId: relation.from, targets: new Map() });
    const group = groups.get(key);
    if (!group.targets.has(relation.to)) group.targets.set(relation.to, []);
    group.targets.get(relation.to).push(relation);
  }

  const conflicts = [];
  for (const group of groups.values()) {
    if (group.targets.size < 2) continue;
    const claims = [];
    for (const [targetId, targetRelations] of group.targets) {
      for (const relation of targetRelations) {
        claims.push({
          relationId: relation.id, targetId, status: relation.status,
          confidence: relation.confidence, evidenceRefs: [...relation.evidenceRefs],
          provenance: structuredClone(relation.provenance)
        });
      }
    }
    claims.sort((a, b) => a.relationId.localeCompare(b.relationId));
    conflicts.push({
      id: `knowledge-conflict:${encodeURIComponent(group.type)}:${encodeURIComponent(group.subjectId)}`,
      kind: "competing_claims", state: "unresolved", relationType: group.type,
      subjectId: group.subjectId, claims
    });
  }
  conflicts.sort((a, b) => a.id.localeCompare(b.id));

  const explicitContradictions = active
    .filter(relation => relation.type === "contradicts")
    .map(relation => ({
      relationId: relation.id, from: relation.from, to: relation.to,
      status: relation.status, confidence: relation.confidence,
      evidenceRefs: [...relation.evidenceRefs], provenance: structuredClone(relation.provenance)
    }))
    .sort((a, b) => a.relationId.localeCompare(b.relationId));

  return {
    revision: knowledgeStore.revision,
    summary: {
      competingConflictCount: conflicts.length,
      competingClaimCount: conflicts.reduce((count, conflict) => count + conflict.claims.length, 0),
      explicitContradictionCount: explicitContradictions.length
    },
    conflicts, explicitContradictions
  };
}
