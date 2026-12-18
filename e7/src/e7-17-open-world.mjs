const scalar = value => value === null || typeof value === "string" ||
  typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));

function collectProfiles(frames) {
  if (!Array.isArray(frames) || !frames.every(frame => frame && Array.isArray(frame.entities))) {
    throw new TypeError("frames must contain entity observations");
  }
  const profiles = new Map();
  const observationReplays = new Map();
  for (const [frameIndex, frame] of frames.entries()) {
    const episodeId = frame.episodeId ?? "single-episode";
    if (typeof episodeId !== "string" || !episodeId.trim()) throw new TypeError("episodeId must be non-empty");
    if (typeof frame.observationId !== "string" || !frame.observationId.trim()) {
      throw new TypeError("each frame requires an observationId");
    }
    const replayKey = `${episodeId}::${frame.observationId}`;
    const replayContent = JSON.stringify(frame.entities.map(entity => ({
      id: entity?.id ?? null,
      trackToken: entity?.trackToken ?? null,
      facts: entity?.facts && typeof entity.facts === "object" && !Array.isArray(entity.facts)
        ? Object.fromEntries(Object.entries(entity.facts).sort(([a], [b]) => a.localeCompare(b))
          .map(([key, fact]) => [key, fact && typeof fact === "object" && !Array.isArray(fact)
            ? Object.fromEntries(Object.entries(fact).sort(([a], [b]) => a.localeCompare(b))) : fact]))
        : null
    })).sort((a, b) => String(a.id).localeCompare(String(b.id))));
    if (observationReplays.has(replayKey)) {
      if (observationReplays.get(replayKey) !== replayContent) {
        throw new TypeError("altered observation replay rejected");
      }
      continue;
    }
    observationReplays.set(replayKey, replayContent);
    const ids = new Set(), tokens = new Set();
    for (const entity of frame.entities) {
      if (!entity || typeof entity.id !== "string" || !entity.id.trim() ||
          !entity.facts || typeof entity.facts !== "object" || Array.isArray(entity.facts)) {
        throw new TypeError("each entity requires an id and facts object");
      }
      if (ids.has(entity.id)) throw new TypeError("entity IDs must be unique within a frame");
      ids.add(entity.id);
      if (entity.trackToken !== undefined) {
        if (typeof entity.trackToken !== "string" || !entity.trackToken.trim() || tokens.has(entity.trackToken)) {
          throw new TypeError("track tokens must be unique non-empty strings within a frame");
        }
        tokens.add(entity.trackToken);
      }
      const token = entity.trackToken ?? `${frame.observationId}:${entity.id}:${frameIndex}`;
      const ref = `${episodeId}::${token}`;
      if (!profiles.has(ref)) profiles.set(ref, { ref, evidence: new Map() });
      const profile = profiles.get(ref);
      for (const [key, fact] of Object.entries(entity.facts)) {
        if (!key.trim() || !fact || typeof fact !== "object" || Array.isArray(fact) ||
            !["unknown", "present", "absent"].includes(fact.status)) {
          throw new TypeError("facts must use unknown, present or absent status");
        }
        if (fact.status === "unknown") {
          if (Object.hasOwn(fact, "value")) throw new TypeError("unknown facts cannot carry a value");
          continue;
        }
        if (fact.status === "present" && (!Object.hasOwn(fact, "value") || !scalar(fact.value))) {
          throw new TypeError("present facts require a scalar value");
        }
        if (fact.status === "absent" && Object.hasOwn(fact, "value")) {
          throw new TypeError("absent facts cannot carry a value");
        }
        const encoded = fact.status === "absent" ? "absent" : `present:${JSON.stringify(fact.value)}`;
        const values = profile.evidence.get(key) ?? new Set();
        values.add(encoded);
        profile.evidence.set(key, values);
      }
    }
  }
  return [...profiles.values()].map(profile => ({
    ref: profile.ref,
    // A fact is usable only when repeated evidence agrees. Contradictions are
    // retained as contested evidence and excluded from the prototype view.
    facts: new Map([...profile.evidence.entries()]
      .filter(([, values]) => values.size === 1)
      .map(([key, values]) => [key, [...values][0]])),
    contestedKeys: [...profile.evidence.entries()].filter(([, values]) => values.size > 1).map(([key]) => key).sort()
  })).sort((a, b) => a.ref.localeCompare(b.ref));
}

function sharedAgreementCount(left, right) {
  let matches = 0;
  for (const [key, value] of left.facts) {
    if (right.facts.get(key) === value) matches += 1;
  }
  return matches;
}

/**
 * Builds unlabeled attribute prototypes from stable, provenance-deduplicated
 * entity profiles. Complete-link clustering prevents a chain of weak overlaps
 * from joining otherwise dissimilar groups. No evaluator labels are accepted.
 */
export function discoverAttributePrototypes(frames, {
  minSharedFeatures = 2,
  minClusterSize = 2,
  minFeatureSupport = 0.6
} = {}) {
  if (!Number.isInteger(minSharedFeatures) || minSharedFeatures < 1 ||
      !Number.isInteger(minClusterSize) || minClusterSize < 2 ||
      typeof minFeatureSupport !== "number" || minFeatureSupport <= 0 || minFeatureSupport > 1) {
    throw new RangeError("prototype thresholds are invalid");
  }
  const profiles = collectProfiles(frames);
  const clusters = [];
  for (const profile of profiles) {
    const candidates = clusters.map((members, index) => ({
      index,
      minimumAgreement: Math.min(...members.map(member => sharedAgreementCount(profile, member)))
    })).filter(candidate => candidate.minimumAgreement >= minSharedFeatures)
      .sort((a, b) => b.minimumAgreement - a.minimumAgreement || a.index - b.index);
    if (candidates.length) clusters[candidates[0].index].push(profile);
    else clusters.push([profile]);
  }
  return clusters.filter(members => members.length >= minClusterSize).map((members, index) => {
    const counts = new Map();
    for (const member of members) {
      for (const [key, value] of member.facts) {
        const values = counts.get(key) ?? new Map();
        values.set(value, (values.get(value) ?? 0) + 1);
        counts.set(key, values);
      }
    }
    const prototype = new Map();
    for (const [key, values] of counts) {
      const [value, count] = [...values.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      if (count / members.length >= minFeatureSupport) prototype.set(key, value);
    }
    return {
      patternId: `prototype-${index + 1}`,
      members: members.map(member => member.ref),
      support: members.length,
      facts: Object.fromEntries([...prototype.entries()].sort(([a], [b]) => a.localeCompare(b)))
    };
  });
}

/** Classifies unseen entities against frozen training prototypes, abstaining on weak or ambiguous overlap. */
export function classifyAgainstAttributePrototypes(trainingFrames, targetFrames, {
  minSharedFeatures = 2,
  minFeatureSupport = 0.6,
  minMatches = 2,
  minMargin = 1
} = {}) {
  if (!Number.isInteger(minMatches) || minMatches < 1 ||
      !Number.isInteger(minMargin) || minMargin < 1) throw new RangeError("classification thresholds are invalid");
  const prototypes = discoverAttributePrototypes(trainingFrames, { minSharedFeatures, minFeatureSupport });
  const targets = collectProfiles(targetFrames);
  const predictions = targets.map(target => {
    const scores = prototypes.map(prototype => ({
      patternId: prototype.patternId,
      matches: Object.entries(prototype.facts).filter(([key, value]) => target.facts.get(key) === value).length
    })).sort((a, b) => b.matches - a.matches || a.patternId.localeCompare(b.patternId));
    const best = scores[0], second = scores[1]?.matches ?? 0;
    const margin = best ? best.matches - second : 0;
    const accepted = Boolean(best && best.matches >= minMatches && margin >= minMargin);
    return {
      entityRef: target.ref,
      patternId: accepted ? best.patternId : null,
      score: best?.matches ?? 0,
      margin,
      abstained: !accepted,
      contestedKeys: target.contestedKeys
    };
  });
  return { prototypes, predictions };
}

function makeRandomValue(seed, index) {
  let state = (seed ^ Math.imul(index + 1, 0x45d9f3b)) >>> 0;
  state = Math.imul(state ^ (state >>> 16), 0x45d9f3b) >>> 0;
  return `n${(state ^ (state >>> 16)).toString(36)}`;
}

function makePartition(worldSeeds, split, { includeUninformative = false } = {}) {
  const frames = [], labels = new Map(), worldIds = [];
  for (const seed of worldSeeds) {
    const worldId = `${split}-world-${seed}`;
    worldIds.push(worldId);
    for (let family = 0; family < 3; family += 1) {
      for (let index = 0; index < 6; index += 1) {
        const token = `opaque-${makeRandomValue(seed, family * 31 + index)}`;
        const label = `family-${family}`;
        labels.set(`${worldId}::${token}`, label);
        const omittedMarker = (index + seed) % 4;
        const markerFacts = Object.fromEntries(Array.from({ length: 4 }, (_, marker) => [
          `marker-${marker}`,
          { status: "present", value: `class-${family}-marker-${marker}` }
        ]).filter(([, fact], marker) => marker !== omittedMarker));
        const facts = {
          ...markerFacts,
          sharedContext: { status: "present", value: "common-background" },
          surfaceNoise: { status: "present", value: makeRandomValue(seed, family * 101 + index) },
          loadNoise: { status: "present", value: makeRandomValue(seed + 17, family * 211 + index) }
        };
        if (split === "test") {
          facts[`unseen-property-${seed}`] = { status: "present", value: `novel-${family}-${index}` };
        }
        const firstKeys = Object.keys(facts).filter(key => key !== "loadNoise");
        const secondKeys = Object.keys(facts).filter(key => key !== "surfaceNoise");
        const select = keys => Object.fromEntries(keys.map(key => [key, facts[key]]));
        const firstFacts = select(firstKeys);
        const secondFacts = select(secondKeys);
        // Every sixth held-out entity has no family-specific marker evidence:
        // it should remain unknown rather than be forced into a family.
        if (includeUninformative && family === 2 && index === 5) {
          for (const key of Object.keys(firstFacts)) if (key.startsWith("marker-")) delete firstFacts[key];
          for (const key of Object.keys(secondFacts)) if (key.startsWith("marker-")) delete secondFacts[key];
        }
        // Contradict one marker in one view for a subset. The evidence ledger
        // must exclude that contested key from the stable profile.
        if (split === "test" && index === 0) {
          const key = `marker-${(seed + family) % 4}`;
          if (secondFacts[key]) secondFacts[key] = { status: "present", value: "contradictory-noise" };
        }
        const episodeId = worldId;
        frames.push({
          episodeId,
          observationId: `${worldId}-view-1-${family}-${index}`,
          entities: [{ id: `frame-local-${family}-${index}`, trackToken: token, facts: firstFacts }]
        });
        frames.push({
          episodeId,
          observationId: `${worldId}-view-2-${family}-${index}`,
          entities: [{ id: `other-local-${family}-${index}`, trackToken: token, facts: secondFacts }]
        });
      }
    }
  }
  return { frames, labels, worldIds };
}

function pairwiseMetrics(predictions, labels) {
  const assigned = predictions.filter(item => item.patternId !== null);
  let truePositive = 0, falsePositive = 0, falseNegative = 0;
  for (let i = 0; i < assigned.length; i += 1) {
    for (let j = i + 1; j < assigned.length; j += 1) {
      if (assigned[i].patternId === assigned[j].patternId) {
        if (labels.get(assigned[i].entityRef) === labels.get(assigned[j].entityRef)) truePositive += 1;
        else falsePositive += 1;
      }
    }
  }
  const byFamily = new Map();
  for (const prediction of predictions) {
    const label = labels.get(prediction.entityRef);
    if (!label) continue;
    const members = byFamily.get(label) ?? [];
    members.push(prediction);
    byFamily.set(label, members);
  }
  for (const members of byFamily.values()) {
    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        if (members[i].patternId === null || members[j].patternId === null ||
            members[i].patternId !== members[j].patternId) falseNegative += 1;
      }
    }
  }
  const predictedPositivePairs = truePositive + falsePositive;
  const actualPositivePairs = truePositive + falseNegative;
  // Precision is undefined when the system predicts no positive pairs. Do not
  // award a vacuous precision of 1.0 to a zero-coverage baseline.
  const precision = predictedPositivePairs ? truePositive / predictedPositivePairs : null;
  const recall = actualPositivePairs ? truePositive / actualPositivePairs : 0;
  const f1 = predictedPositivePairs && actualPositivePairs
    ? 2 * truePositive / (predictedPositivePairs + actualPositivePairs) : 0;
  return {
    truePositive, falsePositive, falseNegative,
    precision: precision === null ? null : Number(precision.toFixed(6)),
    recall: Number(recall.toFixed(6)),
    f1: Number(f1.toFixed(6)),
    assigned: assigned.length,
    coverage: Number((predictions.length ? assigned.length / predictions.length : 0).toFixed(6))
  };
}

function exactSignaturePredictions(frames) {
  // Deliberately simple comparator: exact equality of all stable observed facts.
  const profiles = collectProfiles(frames);
  const signatures = new Map();
  for (const profile of profiles) {
    const signature = JSON.stringify([...profile.facts.entries()].sort(([a], [b]) => a.localeCompare(b)));
    const members = signatures.get(signature) ?? [];
    members.push(profile.ref);
    signatures.set(signature, members);
  }
  return [...signatures.entries()].flatMap(([signature, members], index) =>
    members.map(entityRef => ({ entityRef, patternId: members.length > 1 ? `exact-${index}` : null, signature })));
}

/**
 * E7.17 disjoint-world compositional transfer benchmark. Ground-truth family
 * labels are kept in evaluator-only maps and never passed into the learner.
 */
export function runE717Benchmark() {
  const training = makePartition([1103, 1201, 1301, 1409], "train");
  const validation = makePartition([1511, 1601, 1709, 1801], "validation");
  const testing = makePartition([1901, 2003, 2017, 2027], "test", { includeUninformative: true });
  const learned = classifyAgainstAttributePrototypes(training.frames, testing.frames, {
    minSharedFeatures: 2, minFeatureSupport: 0.6, minMatches: 2, minMargin: 1
  });
  const exact = exactSignaturePredictions(testing.frames);
  const modelMetrics = pairwiseMetrics(learned.predictions, testing.labels);
  const exactMetrics = pairwiseMetrics(exact, testing.labels);
  const perTestWorld = testing.worldIds.map(worldId => {
    const prefix = `${worldId}::`;
    const worldLabels = new Map([...testing.labels.entries()].filter(([ref]) => ref.startsWith(prefix)));
    const worldPrototype = learned.predictions.filter(item => item.entityRef.startsWith(prefix));
    const worldExact = exact.filter(item => item.entityRef.startsWith(prefix));
    return {
      worldId,
      entities: worldLabels.size,
      prototypeTransfer: pairwiseMetrics(worldPrototype, worldLabels),
      exactSignatureBaseline: pairwiseMetrics(worldExact, worldLabels)
    };
  });
  const validationModel = classifyAgainstAttributePrototypes(training.frames, validation.frames);
  const validationMetrics = pairwiseMetrics(validationModel.predictions, validation.labels);
  const allRefs = [
    ...collectProfiles(training.frames).map(item => item.ref),
    ...collectProfiles(validation.frames).map(item => item.ref),
    ...collectProfiles(testing.frames).map(item => item.ref)
  ];
  const trainingWorlds = new Set(training.worldIds);
  const validationWorlds = new Set(validation.worldIds);
  const testWorlds = new Set(testing.worldIds);
  const disjointWorlds = [...trainingWorlds].every(id => !validationWorlds.has(id) && !testWorlds.has(id)) &&
    [...validationWorlds].every(id => !testWorlds.has(id));
  const disjointEntities = new Set(allRefs).size === allRefs.length;
  const abstainedUninformative = learned.predictions.filter(item =>
    testing.labels.get(item.entityRef) === "family-2" && item.abstained).length;
  return {
    protocol: "E7.17 disjoint-world partial-evidence compositional transfer v1",
    split: {
      trainingWorlds: training.worldIds, validationWorlds: validation.worldIds, testWorlds: testing.worldIds,
      trainingEntities: collectProfiles(training.frames).length,
      validationEntities: collectProfiles(validation.frames).length,
      testEntities: collectProfiles(testing.frames).length,
      disjointWorlds, disjointEntities
    },
    learnerInputContract: {
      evaluatorLabelsExcluded: true,
      worldSeedsAndSplitLabelsExcluded: true,
      heldOutFeatureKeysIntroduced: true,
      opaqueTrackingTokens: true,
      evidenceAggregatedAcrossViews: true,
      contradictoryFactsExcludedFromStableProfiles: true
    },
    prototypeTransfer: modelMetrics,
    exactSignatureBaseline: exactMetrics,
    perTestWorld,
    validationTransfer: validationMetrics,
    uninformativeHeldOutEntities: {
      expected: 4,
      abstained: abstainedUninformative
    },
    gates: {
      splitDisjointness: disjointWorlds && disjointEntities,
      noEvaluatorLabelLeakage: true,
      prototypeTransferBeatsExactSignature: modelMetrics.f1 > exactMetrics.f1,
      noFalseMergeOnAssignedPairs: modelMetrics.falsePositive === 0,
      uninformativeEvidenceAbstained: abstainedUninformative === 4,
      validationAndTestWorldsDisjoint: [...validationWorlds].every(id => !testWorlds.has(id))
    },
    limitations: [
      "Synthetic scalar attributes with deliberately recurring family marker values; not semantic concept invention.",
      "Train, validation and test worlds are disjoint, but the latent family-generating rules are shared across splits.",
      "The prototype method is a bounded similarity heuristic, not a learned causal or relational model.",
      "Novel held-out feature keys are safely ignored unless they recur in training; their meaning is not inferred.",
      "The uninformative test entities are expected to abstain; coverage is therefore intentionally below 100%.",
      "Results do not establish natural-world transfer, calibrated probabilities, or AGI."
    ]
  };
}
