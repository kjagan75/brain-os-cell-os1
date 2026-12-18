const token = value => String(value);
const sorted = values => [...values].sort((a, b) => token(a).localeCompare(token(b)));
const jaccard = (a, b) => {
  const left = new Set(a), right = new Set(b);
  if (left.size === 0 && right.size === 0) return 1;
  let intersection = 0;
  for (const item of left) if (right.has(item)) intersection += 1;
  return intersection / (left.size + right.size - intersection);
};
const featureSimilarity = (left, right) => {
  const a = new Set(left), b = new Set(right);
  let intersection = 0;
  for (const item of a) if (b.has(item)) intersection += 1;
  if (!a.size || !b.size) return 0;
  // Only a smaller query is allowed to treat absent prototype features as unknown.
  // Extra query features are positive evidence and therefore retain Jaccard penalties.
  if (a.size < b.size && a.size >= 2) return intersection / a.size;
  return intersection / (a.size + b.size - intersection);
};
const similarity = (a, b) => {
  const featureSimilarityScore = featureSimilarity(a.filter(item => item.startsWith("feature:")), b.filter(item => item.startsWith("feature:")));
  const roleSimilarity = jaccard(a.filter(item => item.startsWith("role:")), b.filter(item => item.startsWith("role:")));
  const countSimilarity = a.some(item => item.startsWith("feature-count:")) && b.some(item => item.startsWith("feature-count:")) &&
    a.find(item => item.startsWith("feature-count:")) === b.find(item => item.startsWith("feature-count:")) ? 1 : 0;
  return 0.4 * featureSimilarityScore + 0.4 * roleSimilarity + 0.2 * countSimilarity;
};
const stable = value => JSON.stringify(value);

function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || !Array.isArray(snapshot.entities) || !Array.isArray(snapshot.relations)) {
    throw new TypeError("snapshot must contain entities and relations arrays");
  }
  const ids = new Set();
  for (const entity of snapshot.entities) {
    if (!entity || typeof entity.id !== "string" || !entity.id || ids.has(entity.id)) throw new TypeError("entity IDs must be unique non-empty strings");
    ids.add(entity.id);
    if (!entity.features || typeof entity.features !== "object" || Array.isArray(entity.features)) throw new TypeError("entity features must be an object");
    for (const value of Object.values(entity.features)) {
      if (value !== null && !["string", "number", "boolean"].includes(typeof value)) throw new TypeError("feature values must be scalar or null");
    }
  }
  for (const relation of snapshot.relations) {
    if (!relation || typeof relation.source !== "string" || typeof relation.target !== "string" || typeof relation.type !== "string" || !relation.type) {
      throw new TypeError("relations require source, target and opaque type tokens");
    }
    if (!ids.has(relation.source) || !ids.has(relation.target)) throw new TypeError("relation endpoints must exist in the same snapshot");
  }
}

function featureSignature(entity) {
  return sorted(Object.keys(entity.features));
}

function relationProfile(entityId, relations) {
  const profile = [];
  for (const relation of relations) {
    if (relation.source === entityId) profile.push("out");
    if (relation.target === entityId) profile.push("in");
  }
  return sorted(profile);
}

export class OpenWorldLearner {
  #minimumSupport;
  #similarityThreshold;
  #minimumSimilarityMargin;
  #observations = 0;
  #knownFeatureTokens = new Set();
  #knownRelationTokens = new Set();
  #families = new Map();
  #relationCounts = new Map();
  #novelty = [];

  constructor({ minimumSupport = 2, similarityThreshold = 0.7, minimumSimilarityMargin = 0.08 } = {}) {
    if (!Number.isInteger(minimumSupport) || minimumSupport < 1) throw new RangeError("minimumSupport must be a positive integer");
    if (typeof similarityThreshold !== "number" || similarityThreshold <= 0 || similarityThreshold > 1) throw new RangeError("similarityThreshold must be in (0, 1]");
    if (typeof minimumSimilarityMargin !== "number" || minimumSimilarityMargin < 0 || minimumSimilarityMargin > 1) throw new RangeError("minimumSimilarityMargin must be in [0, 1]");
    this.#minimumSupport = minimumSupport;
    this.#similarityThreshold = similarityThreshold;
    this.#minimumSimilarityMargin = minimumSimilarityMargin;
  }

  observe(snapshot) {
    validateSnapshot(snapshot);
    if (typeof snapshot.observationId !== "string" || snapshot.observationId.trim().length === 0) {
      throw new TypeError("snapshot.observationId is required; independent evidence needs caller-supplied provenance");
    }
    this.#observations += 1;
    const observationId = snapshot.observationId;
    const entityIds = new Set(snapshot.entities.map(entity => entity.id));
    const localFamilies = new Map();
    const assignmentDiagnostics = {};

    for (const entity of snapshot.entities) {
      const signature = featureSignature(entity);
      const profile = relationProfile(entity.id, snapshot.relations);
      const structuralTokens = [...signature.map(key => `feature:${key}`), `feature-count:${signature.length}`, ...profile.map(key => `role:${key}`)];
      for (const key of signature) {
        if (!this.#knownFeatureTokens.has(key)) {
          this.#knownFeatureTokens.add(key);
          this.#novelty.push({ observation: this.#observations, kind: "new-feature-token", entityId: entity.id, token: key });
        }
      }
      let best = null, bestScore = -1, secondBestScore = -1, bestMatchingFeatureKeys = [];
      for (const family of this.#families.values()) {
        // Matching evidence is family-local: a token learned in one family
        // must not become a cue for every other family.
        const familyKnownFeatureKeys = signature.filter(key =>
          family.prototypeVariants.some(variant => variant.includes(`feature:${key}`))
        );
        const familyMatchingTokens = [
          ...familyKnownFeatureKeys.map(key => `feature:${key}`),
          `feature-count:${familyKnownFeatureKeys.length}`,
          ...profile.map(key => `role:${key}`)
        ];
        const score = Math.max(...family.prototypeVariants.map(variant => similarity(familyMatchingTokens, variant)));
        if (score > bestScore || (score === bestScore && family.id < (best?.id ?? "\\uffff"))) {
          secondBestScore = bestScore;
          best = family; bestScore = score; bestMatchingFeatureKeys = familyKnownFeatureKeys;
        } else if (score > secondBestScore) {
          secondBestScore = score;
        }
      }

      const priorBestScore = best ? Math.max(0, bestScore) : 0;
      const similarityMargin = best ? bestScore - secondBestScore : null;
      const insufficientFeatureEvidence = bestMatchingFeatureKeys.length < 2;
      const matchedExisting = Boolean(best) && !insufficientFeatureEvidence && bestScore >= this.#similarityThreshold &&
        similarityMargin >= this.#minimumSimilarityMargin;
      if (!matchedExisting) {
        const id = `family-${String(this.#families.size + 1).padStart(4, "0")}`;
        best = { id, observationIds: new Set(), entityCount: 0, prototypeTokens: structuralTokens, prototypeVariants: [structuralTokens], featureCounts: new Map(), featureObservationIds: new Map(), featureValues: new Map() };
        this.#families.set(id, best);
        this.#novelty.push({ observation: this.#observations, kind: "new-structural-family", familyId: id, entityId: entity.id });
      } else {
        const newlySeen = structuralTokens.filter(item => !best.prototypeTokens.includes(item));
        if (newlySeen.length) this.#novelty.push({ observation: this.#observations, kind: "new-structural-features", familyId: best.id, entityId: entity.id, tokens: sorted(newlySeen) });
      }

      best.observationIds.add(observationId);
      best.entityCount += 1;
      for (const key of signature) {
        best.featureCounts.set(key, (best.featureCounts.get(key) ?? 0) + 1);
        const featureObservations = best.featureObservationIds.get(key) ?? new Set();
        featureObservations.add(observationId);
        best.featureObservationIds.set(key, featureObservations);
        const valueKey = stable(entity.features[key]);
        const values = best.featureValues.get(key) ?? new Map();
        const priorValue = values.get(valueKey) ?? { value: entity.features[key], support: 0, observationIds: new Set() };
        priorValue.support += 1;
        priorValue.observationIds.add(observationId);
        values.set(valueKey, priorValue);
        best.featureValues.set(key, values);
      }

      // Promote a new feature cue only after independent support across frames.
      const evidenceBackedFeatureKeys = signature.filter(key =>
        (best.featureObservationIds.get(key)?.size ?? 0) >= this.#minimumSupport ||
        best.prototypeVariants.some(variant => variant.includes(`feature:${key}`))
      );
      const evidenceBackedVariant = [
        ...evidenceBackedFeatureKeys.map(key => `feature:${key}`),
        `feature-count:${evidenceBackedFeatureKeys.length}`,
        ...profile.map(key => `role:${key}`)
      ];
      if (!best.prototypeVariants.some(variant => stable(variant) === stable(evidenceBackedVariant)) && best.prototypeVariants.length < 32) {
        best.prototypeVariants.push(evidenceBackedVariant);
      }
      localFamilies.set(entity.id, best.id);
      assignmentDiagnostics[entity.id] = {
        decision: matchedExisting ? "matched-existing" : "new-candidate",
        abstainedFromExistingFamilies: !matchedExisting,
        similarityConfidence: priorBestScore,
        similarityMargin,
        abstentionReason: matchedExisting ? null : insufficientFeatureEvidence ? "insufficient-distinctive-feature-evidence" :
          best && bestScore >= this.#similarityThreshold && similarityMargin < this.#minimumSimilarityMargin ? "ambiguous-family-similarity" :
          "insufficient-similarity-evidence"
      };
    }

    for (const relation of snapshot.relations) {
      if (!this.#knownRelationTokens.has(relation.type)) {
        this.#knownRelationTokens.add(relation.type);
        this.#novelty.push({ observation: this.#observations, kind: "new-relation-token", token: relation.type });
      }
      const sourceFamily = localFamilies.get(relation.source);
      const targetFamily = localFamilies.get(relation.target);
      const key = JSON.stringify([sourceFamily, targetFamily]);
      const prior = this.#relationCounts.get(key) ?? { sourceFamily, targetFamily, observationIds: new Set(), edgeCount: 0, typeTokens: new Map() };
      prior.observationIds.add(observationId);
      prior.edgeCount += 1;
      prior.typeTokens.set(relation.type, (prior.typeTokens.get(relation.type) ?? 0) + 1);
      this.#relationCounts.set(key, prior);
    }

    const result = this.summary({ observedEntityIds: sorted(entityIds) });
    return { ...result, assignments: Object.fromEntries(localFamilies), assignmentDiagnostics };
  }

  summary({ observedEntityIds = [] } = {}) {
    const families = [...this.#families.values()].map(family => {
      const support = family.observationIds.size;
      return {
        id: family.id,
        support,
        independentObservationSupport: support,
        observationRefs: sorted(family.observationIds),
        entityCount: family.entityCount,
        mature: support >= this.#minimumSupport,
        prototypeTokens: sorted(family.prototypeTokens),
        prototypeVariantCount: family.prototypeVariants.length,
        featureRegularities: [...family.featureCounts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, count]) => ({
          token: key, support: count,
          independentObservationSupport: (family.featureObservationIds.get(key) ?? new Set()).size,
          prevalence: count / family.entityCount,
          observedValues: [...(family.featureValues.get(key) ?? new Map()).values()].map(item => ({
            value: item.value, support: item.support, independentObservationSupport: item.observationIds.size
          }))
        }))
      };
    }).sort((a, b) => a.id.localeCompare(b.id));

    const relationPatterns = [...this.#relationCounts.values()]
      .map(item => ({
        sourceFamily: item.sourceFamily, targetFamily: item.targetFamily,
        support: item.observationIds.size, independentObservationSupport: item.observationIds.size,
        edgeCount: item.edgeCount, observationRefs: sorted(item.observationIds), mature: item.observationIds.size >= this.#minimumSupport,
        observedTypeTokens: [...item.typeTokens.keys()].sort()
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

    return {
      observationCount: this.#observations,
      observedEntityIds: sorted(observedEntityIds),
      families,
      relationPatterns,
      novelty: this.#novelty.map(item => ({ ...item, tokens: item.tokens ? [...item.tokens] : undefined })),
      epistemicNote: "Families and relation patterns are structural hypotheses over opaque tokens; they do not establish human semantics or causality. Maturity counts distinct observation IDs, not entities or edges."
    };
  }
}
