import { discoverAttributePrototypes, classifyAgainstAttributePrototypes } from "./e7-17-open-world.mjs";

const CONCEPT_CODES = Object.freeze([
  ["round", "rotate", "steady"],
  ["round", "slide", "pulse"],
  ["square", "rotate", "pulse"],
  ["square", "slide", "steady"]
]);
const FEATURE_KEYS = Object.freeze(["geometry", "motion", "response"]);
const TRAIN_SEEDS = Object.freeze([3109, 3203, 3301, 3407, 3413, 3511, 3613, 3709]);
const VALIDATION_SEEDS = Object.freeze([3803, 3907, 4001, 4103, 4201, 4211, 4217, 4303]);
const TEST_SEEDS = Object.freeze([4409, 4507, 4603, 4703, 4801, 4903, 5003, 5107]);

function opaque(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

function makePartition(seeds, split, { includeNovelComposition = false, includeUninformative = false } = {}) {
  const frames = [], labels = new Map(), worldIds = [], uninformativeRefs = new Set();
  for (const seed of seeds) {
    const episodeId = `episode-${opaque(`world:${seed}`)}`;
    worldIds.push(episodeId);
    const families = includeNovelComposition ? [0, 1, 2, 3] : [0, 1, 2];
    for (const concept of families) {
      for (let index = 0; index < 6; index += 1) {
        const token = `track-${opaque(`${seed}:${concept}:${index}`)}`;
        const entityId = `entity-${opaque(`id:${seed}:${concept}:${index}`)}`;
        labels.set(`${episodeId}::${token}`, `concept-${concept}`);
        const [geometry, motion, response] = CONCEPT_CODES[concept];
        const factsA = {
          geometry: { status: "present", value: geometry },
          motion: { status: "present", value: motion },
          surfaceNoise: { status: "present", value: `noise-${opaque(`surface:${seed}:${concept}:${index}`)}` }
        };
        const factsB = {
          motion: { status: "present", value: motion },
          response: { status: "present", value: response },
          loadNoise: { status: "present", value: `noise-${opaque(`load:${seed}:${concept}:${index}`)}` }
        };
        if (split === "test" && index === 0) {
          factsB.motion = { status: "present", value: motion === "rotate" ? "slide" : "rotate" };
        }
        if (includeUninformative && concept === 2 && index === 5) {
          uninformativeRefs.add(`${episodeId}::${token}`);
          for (const key of FEATURE_KEYS) {
            delete factsA[key];
            delete factsB[key];
          }
        }
        const viewA = `observation-${opaque(`${seed}:a:${concept}:${index}`)}`;
        const viewB = `observation-${opaque(`${seed}:b:${concept}:${index}`)}`;
        frames.push({
          episodeId, observationId: viewA,
          entities: [{ id: entityId, trackToken: token, facts: factsA }]
        });
        frames.push({
          episodeId, observationId: viewB,
          entities: [{ id: entityId, trackToken: token, facts: factsB }]
        });
      }
    }
  }
  return { frames, labels, worldIds, uninformativeRefs };
}

function collectProfiles(frames) {
  const profiles = new Map();
  for (const frame of frames) {
    for (const entity of frame.entities) {
      const ref = `${frame.episodeId}::${entity.trackToken}`;
      const profile = profiles.get(ref) ?? { ref, evidence: new Map() };
      for (const [key, fact] of Object.entries(entity.facts)) {
        if (fact.status !== "present") continue;
        const values = profile.evidence.get(key) ?? new Set();
        values.add(JSON.stringify(fact.value));
        profile.evidence.set(key, values);
      }
      profiles.set(ref, profile);
    }
  }
  return [...profiles.values()].map(profile => ({
    ref: profile.ref,
    facts: new Map([...profile.evidence.entries()]
      .filter(([, values]) => values.size === 1)
      .map(([key, values]) => [key, [...values][0]]))
  })).sort((a, b) => a.ref.localeCompare(b.ref));
}

function pairwiseMetrics(predictions, labels) {
  const known = predictions.filter(item => labels.get(item.entityRef) !== "concept-3");
  const assigned = known.filter(item => item.patternId !== null);
  let truePositive = 0, falsePositive = 0, falseNegative = 0;
  const byConcept = new Map();
  for (const item of known) {
    const concept = labels.get(item.entityRef);
    const members = byConcept.get(concept) ?? [];
    members.push(item);
    byConcept.set(concept, members);
  }
  for (let i = 0; i < assigned.length; i += 1) {
    for (let j = i + 1; j < assigned.length; j += 1) {
      if (assigned[i].patternId === assigned[j].patternId) {
        if (labels.get(assigned[i].entityRef) === labels.get(assigned[j].entityRef)) truePositive += 1;
        else falsePositive += 1;
      }
    }
  }
  for (const members of byConcept.values()) {
    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        if (members[i].patternId === null || members[j].patternId === null ||
            members[i].patternId !== members[j].patternId) falseNegative += 1;
      }
    }
  }
  const predicted = truePositive + falsePositive;
  const actual = truePositive + falseNegative;
  return {
    truePositive, falsePositive, falseNegative,
    precision: predicted ? Number((truePositive / predicted).toFixed(6)) : null,
    recall: actual ? Number((truePositive / actual).toFixed(6)) : 0,
    f1: predicted && actual ? Number((2 * truePositive / (predicted + actual)).toFixed(6)) : 0,
    assigned: assigned.length,
    evaluated: known.length,
    coverage: known.length ? Number((assigned.length / known.length).toFixed(6)) : 0
  };
}

function singleFeatureBaseline(frames, key) {
  return collectProfiles(frames).map(profile => ({
    entityRef: profile.ref,
    patternId: profile.facts.has(key) ? `${key}:${profile.facts.get(key)}` : null
  }));
}

function pairwiseConjunctionBaseline(frames, leftKey, rightKey) {
  return collectProfiles(frames).map(profile => ({
    entityRef: profile.ref,
    patternId: profile.facts.has(leftKey) && profile.facts.has(rightKey)
      ? JSON.stringify([profile.facts.get(leftKey), profile.facts.get(rightKey)]) : null
  }));
}

function exactSignatureBaseline(frames) {
  const signatures = new Map();
  for (const profile of collectProfiles(frames)) {
    const signature = JSON.stringify([...profile.facts.entries()].sort(([a], [b]) => a.localeCompare(b)));
    const members = signatures.get(signature) ?? [];
    members.push(profile.ref);
    signatures.set(signature, members);
  }
  return [...signatures.entries()].flatMap(([signature, members], index) =>
    members.map(entityRef => ({ entityRef, patternId: members.length > 1 ? `exact-${index}` : null, signature })));
}

/**
 * E7.19 removes family-coded marker values. Concepts are conjunctions of
 * three reusable attributes; every individual attribute value occurs in
 * multiple concepts. The fourth combination is deliberately absent from
 * training and must be treated as an unknown composition, not forced into
 * the nearest known class.
 */
export function runE719Benchmark({ reverseFrames = false } = {}) {
  const training = makePartition(TRAIN_SEEDS, "train");
  const validation = makePartition(VALIDATION_SEEDS, "validation", { includeNovelComposition: true });
  const testing = makePartition(TEST_SEEDS, "test", {
    includeNovelComposition: true, includeUninformative: true
  });
  const ordered = frames => reverseFrames ? [...frames].reverse() : frames;
  const trainFrames = ordered(training.frames);
  const validationFrames = ordered(validation.frames);
  const testFrames = ordered(testing.frames);
  const learned = classifyAgainstAttributePrototypes(trainFrames, testFrames, {
    minSharedFeatures: 2, minFeatureSupport: 0.6, minMatches: 2, minMargin: 1
  });
  const validationLearned = classifyAgainstAttributePrototypes(trainFrames, validationFrames);
  const metrics = pairwiseMetrics(learned.predictions, testing.labels);
  const validationMetrics = pairwiseMetrics(validationLearned.predictions, validation.labels);
  const reverseLearned = classifyAgainstAttributePrototypes([...trainFrames].reverse(), [...testFrames].reverse(), {
    minSharedFeatures: 2, minFeatureSupport: 0.6, minMatches: 2, minMargin: 1
  });
  const reverseMetrics = pairwiseMetrics(reverseLearned.predictions, testing.labels);
  const inputOrderInvariant = JSON.stringify(reverseMetrics) === JSON.stringify(metrics);
  const allEntityRefs = [training, validation, testing].flatMap(part =>
    collectProfiles(part.frames).map(profile => profile.ref));
  const disjointEntities = new Set(allEntityRefs).size === allEntityRefs.length;
  const novelPredictions = learned.predictions.filter(item =>
    testing.labels.get(item.entityRef) === "concept-3");
  const novelAbstained = novelPredictions.filter(item => item.patternId === null).length;
  const uninformativeAbstained = [...testing.uninformativeRefs].filter(ref =>
    learned.predictions.find(item => item.entityRef === ref)?.patternId === null).length;
  const trainingConcepts = [...new Set(training.labels.values())].sort();
  const testConcepts = [...new Set(testing.labels.values())].sort();
  const featureReuse = Object.fromEntries(FEATURE_KEYS.map(key => {
    const values = new Map();
    for (const [concept, tuple] of CONCEPT_CODES.entries()) {
      const value = tuple[FEATURE_KEYS.indexOf(key)];
      const owners = values.get(value) ?? [];
      owners.push(`concept-${concept}`);
      values.set(value, owners);
    }
    return [key, [...values.entries()].map(([value, concepts]) => ({ value, concepts }))];
  }));
  const framesText = JSON.stringify([...trainFrames, ...validationFrames, ...testFrames]);
  const noLabelLeakage = !/concept-[0-3]|family-[0-3]|marker-[0-9]/.test(framesText);
  const allSeeds = [...TRAIN_SEEDS, ...VALIDATION_SEEDS, ...TEST_SEEDS];
  const noSeedOrSplitLeakage = !allSeeds.some(seed => framesText.includes(String(seed))) &&
    !/train|validation|test/.test(framesText);
  const prototypeCount = discoverAttributePrototypes(trainFrames).length;
  const singleCue = Object.fromEntries(FEATURE_KEYS.map(key => [
    key, pairwiseMetrics(singleFeatureBaseline(testFrames, key), testing.labels)
  ]));
  const featurePairs = [["geometry", "motion"], ["geometry", "response"], ["motion", "response"]];
  const pairwiseConjunction = Object.fromEntries(featurePairs.map(([left, right]) => [
    `${left}+${right}`,
    pairwiseMetrics(pairwiseConjunctionBaseline(testFrames, left, right), testing.labels)
  ]));
  const bestPairwiseConjunctionF1 = Math.max(...Object.values(pairwiseConjunction).map(item => item.f1));
  const exact = pairwiseMetrics(exactSignatureBaseline(testFrames), testing.labels);
  const allAbstain = pairwiseMetrics(collectProfiles(testFrames).map(profile => ({
    entityRef: profile.ref, patternId: null
  })), testing.labels);
  const perWorld = testing.worldIds.map(worldId => {
    const predictions = learned.predictions.filter(item => item.entityRef.startsWith(`${worldId}::`));
    const labels = new Map([...testing.labels.entries()].filter(([ref]) => ref.startsWith(`${worldId}::`)));
    const worldMetrics = pairwiseMetrics(predictions, labels);
    const unknown = predictions.filter(item => labels.get(item.entityRef) === "concept-3");
    return { worldId, knownConceptMetrics: worldMetrics,
      novelCompositionEntities: unknown.length,
      novelCompositionAbstained: unknown.filter(item => item.patternId === null).length };
  });
  return {
    protocol: "E7.19 reusable-attribute compositional transfer v1",
    split: {
      trainingWorlds: training.worldIds.length,
      validationWorlds: validation.worldIds.length,
      testWorlds: testing.worldIds.length,
      trainingEntities: collectProfiles(trainFrames).length,
      validationEntities: collectProfiles(validationFrames).length,
      testEntities: collectProfiles(testFrames).length,
      disjointWorlds: new Set([...training.worldIds, ...validation.worldIds, ...testing.worldIds]).size ===
        training.worldIds.length + validation.worldIds.length + testing.worldIds.length,
      disjointEntities,
      trainingConcepts, testConcepts
    },
    learnerInputContract: {
      evaluatorLabelsExcluded: noLabelLeakage,
      worldSeedsAndSplitLabelsExcluded: noSeedOrSplitLeakage,
      familySpecificMarkersRemoved: !/marker-[0-9]|family-[0-3]/.test(framesText),
      reusableFeatureValues: Object.values(featureReuse).every(entries =>
        entries.every(entry => entry.concepts.length === 2)),
      evaluatorTruthSeparate: noLabelLeakage
    },
    featureReuse,
    prototypeTransfer: metrics,
    validationTransfer: validationMetrics,
    novelComposition: {
      expected: novelPredictions.length,
      abstained: novelAbstained,
      rate: novelPredictions.length ? Number((novelAbstained / novelPredictions.length).toFixed(6)) : 0
    },
    baselines: { singleCue, pairwiseConjunction, exactSignature: exact, allAbstain },
    perWorld,
    gates: {
      splitDisjointness: new Set([...training.worldIds, ...validation.worldIds, ...testing.worldIds]).size === 24 &&
        disjointEntities,
      noEvaluatorLabelLeakage: noLabelLeakage,
      familySpecificMarkersRemoved: !/marker-[0-9]|family-[0-3]/.test(framesText),
      reusableFeatureValues: Object.values(featureReuse).every(entries =>
        entries.every(entry => entry.concepts.length === 2)),
      knownConceptTransferBeatsSingleCue: FEATURE_KEYS.every(key => metrics.f1 > singleCue[key].f1),
      pairwiseConjunctionBaselinesReported: Object.keys(pairwiseConjunction).length === 3,
      pairwiseConjunctionComparisonReported: Number.isFinite(bestPairwiseConjunctionF1),
      novelCompositionAbstained: novelPredictions.length > 0 && novelAbstained === novelPredictions.length,
      uninformativeEvidenceAbstained: uninformativeAbstained === testing.uninformativeRefs.size,
      noFalseMergeOnKnownConcepts: metrics.falsePositive === 0,
      inputOrderInvariant
    },
    diagnostics: { prototypeCount, uninformativeEntities: { expected: testing.uninformativeRefs.size, abstained: uninformativeAbstained } },
    limitations: [
      "Synthetic reusable scalar attributes test compositional pattern recognition, not natural-language semantics or real-world grounding.",
      "The known concepts recur across disjoint worlds; this is cross-world transfer, not transfer to a new physical domain.",
      "The held-out fourth combination is expected to trigger abstention; successful invention or explanation of a new concept is not demonstrated.",
      "Feature values are stable across worlds. Synonymy, noisy semantic equivalence and causal discovery remain untested.",
      "Metrics exclude the deliberately novel fourth concept from known-class pairwise F1 and report its abstention separately."
    ]
  };
}
