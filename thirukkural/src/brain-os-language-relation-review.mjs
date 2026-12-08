const REVIEW_SOURCE_TYPES = new Set([
  "direct_observation", "user_input", "experiment", "external_reference"
]);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const validConfidence = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

/**
 * Review proposed semantic links using independently verified evidence.
 * This is a review capability over the existing E004 relation API, not a new
 * store, graph, language engine, or automatic truth classifier.
 */
export async function reviewLanguageRelations({
  decisions, knowledgeStore, verifyEvidence, reviewedAt
}) {
  if (!knowledgeStore || typeof knowledgeStore.getRelation !== "function" ||
      typeof knowledgeStore.reviewRelation !== "function") {
    throw new TypeError("shared E004 knowledgeStore.getRelation and reviewRelation are required");
  }
  if (typeof verifyEvidence !== "function") {
    throw new TypeError("an evidence verification function is required");
  }
  if (!Array.isArray(decisions)) throw new TypeError("decisions must be an array");
  if (!nonEmpty(reviewedAt) || !Number.isFinite(Date.parse(reviewedAt)) ||
      !/^\d{4}-\d{2}-\d{2}T/.test(reviewedAt)) {
    throw new TypeError("reviewedAt must be an explicit ISO timestamp");
  }

  const outcomes = [];
  for (const [index, decision] of decisions.entries()) {
    const reject = reason => outcomes.push({
      index, relationId: decision?.relationId ?? null, status: "unresolved", reason
    });
    if (!decision || typeof decision !== "object" || Array.isArray(decision) ||
        !nonEmpty(decision.relationId)) {
      reject("relationId is required");
      continue;
    }
    const relation = knowledgeStore.getRelation(decision.relationId);
    if (!relation) {
      reject("relation does not exist");
      continue;
    }
    if (relation.status !== "proposed") {
      reject("only proposed relations can be reviewed");
      continue;
    }
    if (!["validated", "rejected"].includes(decision.status)) {
      reject("review status must be validated or rejected");
      continue;
    }
    if (!validConfidence(decision.confidence)) {
      reject("review confidence in [0,1] is required");
      continue;
    }
    const reviewer = decision.reviewer;
    if (!reviewer || !REVIEW_SOURCE_TYPES.has(reviewer.sourceType) ||
        !nonEmpty(reviewer.sourceRef)) {
      reject("reviewer provenance must identify an observation, user input, experiment or external reference");
      continue;
    }
    if (!Array.isArray(decision.evidenceRefs) || decision.evidenceRefs.length === 0 ||
        decision.evidenceRefs.some(ref => !nonEmpty(ref))) {
      reject("independent review evidence references are required");
      continue;
    }
    const evidenceRefs = [...new Set(decision.evidenceRefs.map(ref => ref.trim()))].sort();
    if (evidenceRefs.length !== decision.evidenceRefs.length) {
      reject("review evidence references must be unique");
      continue;
    }
    const originalEvidence = new Set(relation.evidenceRefs);
    if (!evidenceRefs.some(ref => !originalEvidence.has(ref))) {
      reject("review must include at least one evidence reference independent of the original proposal");
      continue;
    }
    let evidenceValid = true;
    for (const evidenceRef of evidenceRefs) {
      try {
        if (await verifyEvidence(evidenceRef, { relation, decision }) !== true) {
          evidenceValid = false;
          break;
        }
      } catch {
        evidenceValid = false;
        break;
      }
    }
    if (!evidenceValid) {
      reject("one or more review evidence references could not be independently verified");
      continue;
    }

    try {
      const reviewed = await knowledgeStore.reviewRelation(relation.id, {
        status: decision.status,
        confidence: decision.confidence,
        evidenceRefs,
        provenance: {
          sourceType: reviewer.sourceType,
          sourceRef: reviewer.sourceRef.trim(),
          recordedAt: new Date(reviewedAt).toISOString()
        }
      });
      outcomes.push({ index, relationId: relation.id, status: reviewed.status, relation: reviewed });
    } catch (error) {
      reject(error.message);
    }
  }
  return {
    reviewed: outcomes.filter(item => item.status === "validated" || item.status === "rejected").length,
    unresolved: outcomes.filter(item => item.status === "unresolved").length,
    outcomes
  };
}
