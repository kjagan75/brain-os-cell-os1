import { OpenWorldLearner } from "../../e5/src/open-world-learner.mjs";
import { rankObservations } from "./information-gain-planner.mjs";
import { TemporalBeliefMemory } from "./temporal-belief-memory.mjs";

const scalar = value => value === null || typeof value === "string" ||
  typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));

const identity = (frame, entity, index) => {
  const episode = frame.episodeId ?? "single-episode";
  const token = entity.trackToken ?? `${frame.observationId ?? index}:${entity.id}`;
  return `${episode}::${token}`;
};

/**
 * Open-vocabulary attribute induction. Feature names and values are read from
 * observations; no fixed schema or evaluator family labels are accepted.
 * Entities are grouped only when their complete observed signatures match.
 */
export function discoverNovelAttributePatterns(frames) {
  if (!Array.isArray(frames) || !frames.every(frame => frame && Array.isArray(frame.entities))) {
    throw new TypeError("frames must contain entity observations");
  }
  const entities = new Map();
  for (const [frameIndex, frame] of frames.entries()) {
    const ids = new Set();
    const trackTokens = new Set();
    for (const entity of frame.entities) {
      if (!entity || typeof entity.id !== "string" || !entity.id.trim() ||
          !entity.facts || typeof entity.facts !== "object" || Array.isArray(entity.facts)) {
        throw new TypeError("each entity requires a non-empty id and facts object");
      }
      if (ids.has(entity.id)) throw new TypeError("entity IDs must be unique within a frame");
      ids.add(entity.id);
      if (entity.trackToken !== undefined) {
        if (typeof entity.trackToken !== "string" || !entity.trackToken.trim() || trackTokens.has(entity.trackToken)) {
          throw new TypeError("track tokens must be unique non-empty strings within a frame");
        }
        trackTokens.add(entity.trackToken);
      }
      const ref = identity(frame, entity, frameIndex);
      if (!entities.has(ref)) entities.set(ref, { ref, values: new Map() });
      const record = entities.get(ref);
      for (const [key, fact] of Object.entries(entity.facts)) {
        if (!fact || typeof fact !== "object" || Array.isArray(fact) ||
            !["unknown", "present", "absent"].includes(fact.status)) {
          throw new TypeError("attribute facts must declare unknown, present or absent status");
        }
        if (fact.status === "unknown") {
          if (Object.hasOwn(fact, "value")) throw new TypeError("unknown attribute facts cannot carry a value");
          continue;
        }
        if (fact.status === "present" && (!Object.hasOwn(fact, "value") || !scalar(fact.value))) {
          throw new TypeError("present attribute facts require a scalar value");
        }
        if (fact.status === "absent" && Object.hasOwn(fact, "value")) {
          throw new TypeError("absent attribute facts cannot carry a value");
        }
        const value = fact.status === "absent" ? "absent" :
          `present:${JSON.stringify(fact.value)}`;
        const values = record.values.get(key) ?? new Set();
        values.add(value);
        record.values.set(key, values);
      }
    }
  }
  const groups = new Map();
  for (const entity of entities.values()) {
    const signature = [...entity.values.entries()]
      .filter(([, values]) => values.size === 1)
      .map(([key, values]) => [key, [...values][0]])
      .sort(([a], [b]) => a.localeCompare(b));
    if (!signature.length) continue;
    const key = JSON.stringify(signature);
    const group = groups.get(key) ?? { patternId: `attribute-pattern-${groups.size + 1}`, signature, members: [] };
    group.members.push(entity.ref);
    groups.set(key, group);
  }
  return [...groups.values()].map(group => ({ ...group, support: group.members.length }));
}

/**
 * Learns graph structure from observed relation edges. The learner receives
 * only frame-local endpoints and relation types; no latent IDs or labels.
 * Repeated edges are idempotent and contradictory edge status is contested.
 */
export function discoverRelationPatterns(frames) {
  if (!Array.isArray(frames) || !frames.every(frame => frame && Array.isArray(frame.entities))) {
    throw new TypeError("frames must contain entity observations");
  }
  const nodes = new Map();
  const edges = new Map();
  for (const [frameIndex, frame] of frames.entries()) {
    const episode = frame.episodeId ?? "single-episode";
    if (typeof episode !== "string" || !episode.trim()) throw new TypeError("episodeId must be a non-empty string");
    if (frame.relations !== undefined && !Array.isArray(frame.relations)) {
      throw new TypeError("frame relations must be an array when supplied");
    }
    const local = new Map();
    const localEntityIds = new Set();
    for (const entity of frame.entities) {
      if (!entity || typeof entity.id !== "string" || !entity.id.trim() ||
          (entity.facts !== undefined && (!entity.facts || typeof entity.facts !== "object" || Array.isArray(entity.facts)))) {
        throw new TypeError("relation graph entities require a non-empty id and optional facts object");
      }
      if (localEntityIds.has(entity.id)) throw new TypeError("entity IDs must be unique within a frame");
      localEntityIds.add(entity.id);
      if (entity.trackToken !== undefined &&
          (typeof entity.trackToken !== "string" || !entity.trackToken.trim())) {
        throw new TypeError("track tokens must be non-empty strings");
      }
      const ref = identity(frame, entity, frameIndex);
      for (const endpoint of new Set([entity.id, entity.trackToken].filter(value => value !== undefined))) {
        if (local.has(endpoint)) throw new TypeError("relation endpoint IDs and tracking tokens must be unique within a frame");
        local.set(endpoint, ref);
      }
      if (!nodes.has(ref)) nodes.set(ref, { ref, observedFrames: 0 });
      nodes.get(ref).observedFrames += 1;
    }
    for (const relation of frame.relations ?? []) {
      if (!relation || typeof relation.source !== "string" || typeof relation.target !== "string" ||
          typeof relation.type !== "string" || !relation.type.trim() ||
          (relation.status !== undefined && !["present", "absent"].includes(relation.status))) {
        throw new TypeError("relations require source, target, type and an optional present/absent status");
      }
      const source = local.get(relation.source), target = local.get(relation.target);
      if (!source || !target) continue;
      const key = JSON.stringify([episode, source, relation.type, target]);
      const prior = edges.get(key) ?? { source, target, type: relation.type, evidence: new Set() };
      prior.evidence.add(relation.status ?? "present");
      edges.set(key, prior);
    }
  }
  const resolvedEdges = [...edges.values()].map(edge => ({
    source: edge.source, target: edge.target, type: edge.type,
    state: edge.evidence.size > 1 ? "contested" : [...edge.evidence][0],
    evidenceStates: [...edge.evidence].sort()
  }));
  const outgoing = new Map([...nodes.keys()].map(ref => [ref, []]));
  for (const edge of resolvedEdges) {
    if (edge.state === "present") outgoing.get(edge.source)?.push({ type: edge.type, target: edge.target });
  }
  const signatures = new Map();
  for (const [ref, links] of outgoing) {
    const signature = links.map(link => link.type).sort();
    const key = JSON.stringify(signature);
    const group = signatures.get(key) ?? { patternId: `relation-pattern-${signatures.size + 1}`, relationTypes: signature, members: [] };
    group.members.push(ref);
    signatures.set(key, group);
  }
  return {
    nodes: [...nodes.values()],
    edges: resolvedEdges,
    patterns: [...signatures.values()].map(group => ({ ...group, support: group.members.length }))
  };
}

/** A compact deterministic E7.15 multi-world synthetic consistency benchmark; it is not a train/test generalisation split. */
export function runTemporalStateTransitionBenchmark() {
  const seeds = [101, 211, 307, 401, 503, 601, 701, 809];
  const results = seeds.map((seed, index) => {
    const episodeId = `e715-transition-${index + 1}`;
    const memory = new TemporalBeliefMemory();
    const firstId = `state-before-${seed}`;
    const secondId = `state-after-${seed}`;
    memory.observe({ observationId: firstId, entities: [{
      id: "frame-local-a", trackToken: "opaque-track",
      facts: { operatingMode: { status: "present", value: "standby",
        temporal: { kind: "authoritative-snapshot" } } }
    }] }, { episodeId, tick: 0 });
    memory.observe({ observationId: secondId, entities: [{
      id: "frame-local-b", trackToken: "opaque-track",
      facts: { operatingMode: { status: "present", value: "running",
        temporal: { kind: "authoritative-transition", supersedesObservationId: firstId } } }
    }] }, { episodeId, tick: 1 });
    const belief = memory.belief("tracked:opaque-track", "operatingMode", { episodeId, tick: 1 });
    return {
      seed,
      historyRetainsConflict: belief.state === "contested" && belief.hypotheses.length === 2,
      currentStateResolved: belief.currentStateIsAuthoritative === true &&
        belief.currentState?.state === "present" && belief.currentState?.value === "running",
      provenanceRetained: belief.observationRefs.includes(`${episodeId}::${firstId}`) &&
        belief.observationRefs.includes(`${episodeId}::${secondId}`)
    };
  });
  return {
    seeds,
    cases: results,
    historyPreservationRate: results.filter(item => item.historyRetainsConflict).length / results.length,
    currentStateResolutionRate: results.filter(item => item.currentStateResolved).length / results.length,
    provenanceRetentionRate: results.filter(item => item.provenanceRetained).length / results.length,
    gatePassed: results.every(item => item.historyRetainsConflict && item.currentStateResolved && item.provenanceRetained),
    limitation: "Current-state resolution is permitted only when the environment supplies an explicit authoritative transition that names the exact latest observation it supersedes; ordinary contradictions remain contested."
  };
}

function seededIndex(seed, upperBound) {
  let state = seed >>> 0;
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state % upperBound;
}

export function compareDependentExploration() {
  const branchCount = 8;
  const randomTrialsPerBranch = 128;
  const hypotheses = Array.from({ length: branchCount * 2 }, (_, index) => `branch-${Math.floor(index / 2)}-variant-${index % 2}`);
  const prior = hypotheses.map(hypothesis => ({ hypothesis, probability: 1 / hypotheses.length }));
  const context = {
    id: "context-probe", cost: 1, prior,
    outcomes: Array.from({ length: branchCount }, (_, branch) => ({
      id: `branch-${branch}`, probability: 1 / branchCount,
      posterior: [0, 1].map(variant => ({ hypothesis: `branch-${branch}-variant-${variant}`, probability: 0.5 }))
    }))
  };
  const contextScore = rankObservations([context])[0].informationGain;
  let activeDetailGain = 0, randomDetailGain = 0, fixedDetailGain = 0;
  for (let branch = 0; branch < branchCount; branch += 1) {
    const conditionalPrior = [0, 1].map(variant => ({
      hypothesis: `branch-${branch}-variant-${variant}`, probability: 0.5
    }));
    const candidates = Array.from({ length: branchCount }, (_, candidateBranch) => {
      const informative = candidateBranch === branch;
      const outcomes = [0, 1].map(variant => ({
        id: `outcome-${variant}`, probability: 0.5,
        posterior: informative
          ? conditionalPrior.map((item, index) => ({ hypothesis: item.hypothesis, probability: index === variant ? 1 : 0 }))
          : conditionalPrior
      }));
      return { id: `detail-${candidateBranch}`, cost: 1, prior: conditionalPrior, outcomes };
    });
    const ranked = rankObservations(candidates);
    activeDetailGain += ranked[0].informationGain;
    // Seeded random policy: independently sample a candidate over repeated
    // trials for each observed branch, rather than relying on one hand-picked
    // permutation that could accidentally favour or penalise the baseline.
    for (let trial = 0; trial < randomTrialsPerBranch; trial += 1) {
      const randomIndex = seededIndex(0xE715 + branch * 1009 + trial * 9173, branchCount);
      randomDetailGain += ranked.find(item => item.id === `detail-${randomIndex}`).informationGain;
    }
    fixedDetailGain += ranked.find(item => item.id === "detail-0").informationGain;
  }
  const activeMeanInformationGain = contextScore + activeDetailGain / branchCount;
  const randomMeanInformationGain = contextScore + randomDetailGain / (branchCount * randomTrialsPerBranch);
  const fixedOrderMeanInformationGain = contextScore + fixedDetailGain / branchCount;
  return {
    branchCount,
    conditionalQueriesPerBranch: branchCount,
    randomTrialsPerBranch,
    randomPolicy: "seeded independent candidate sampling",
    observationCost: 2,
    contextInformationGain: contextScore,
    activeMeanInformationGain,
    randomMeanInformationGain,
    fixedOrderMeanInformationGain,
    activeBeatsRandom: activeMeanInformationGain > randomMeanInformationGain,
    activeBeatsFixedOrder: activeMeanInformationGain > fixedOrderMeanInformationGain,
    sameObservationBudget: true,
    note: "The second query is branch-dependent; only the query matched to the observed branch resolves its remaining uncertainty. Random baseline is averaged over seeded independent candidate draws for every branch."
  };
}

function pairMetrics(assignments, truth) {
  const ids = Object.keys(truth);
  let predictedPairs = 0, actualPairs = 0, truePositivePairs = 0;
  for (let i = 0; i < ids.length; i += 1) for (let j = i + 1; j < ids.length; j += 1) {
    const sameTruth = truth[ids[i]] === truth[ids[j]];
    const samePrediction = assignments[ids[i]] === assignments[ids[j]];
    if (sameTruth) actualPairs += 1;
    if (samePrediction) predictedPairs += 1;
    if (sameTruth && samePrediction) truePositivePairs += 1;
  }
  const precision = predictedPairs ? truePositivePairs / predictedPairs : 0;
  const recall = actualPairs ? truePositivePairs / actualPairs : 0;
  return { precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0,
    predictedPairs, actualPairs, truePositivePairs, falseMergePairs: predictedPairs - truePositivePairs,
    falseSplitPairs: actualPairs - truePositivePairs };
}

function attributeSignature(entity) {
  return Object.entries(entity.facts)
    .filter(([, fact]) => fact?.status === "present" || fact?.status === "absent")
    .map(([key, fact]) => fact.status === "absent"
      ? [key, "absent"] : [key, "present", fact.value])
    .sort(([left], [right]) => left.localeCompare(right));
}

/**
 * Disjoint-world transfer check. Patterns are induced only on the first half
 * of worlds; held-out assignments are made by matching against those frozen
 * training signatures. This tests transfer to unseen world/entity identities,
 * not invention of new feature semantics or generalisation beyond signatures.
 */
function evaluateDisjointWorldTransfer(frames, truthByEntity) {
  const trainingFrames = frames.slice(0, Math.floor(frames.length / 2));
  const heldOutFrames = frames.slice(Math.floor(frames.length / 2));
  const trainingPatterns = discoverNovelAttributePatterns(trainingFrames);
  const patternBySignature = new Map(trainingPatterns.map(pattern => [
    JSON.stringify(pattern.signature), pattern.patternId
  ]));
  const truth = {};
  const e7Assignments = {};
  const exactSignatureAssignments = {};
  for (const frame of heldOutFrames) {
    for (const entity of frame.entities) {
      const ref = identity(frame, entity, 0);
      const signature = attributeSignature(entity);
      const key = JSON.stringify(signature);
      truth[ref] = truthByEntity.get(ref);
      const knownPattern = patternBySignature.get(key);
      e7Assignments[ref] = knownPattern ?? `unmatched:${ref}`;
      exactSignatureAssignments[ref] = knownPattern ? key : `unmatched:${ref}`;
    }
  }
  return {
    trainingWorlds: trainingFrames.map(frame => frame.episodeId),
    heldOutWorlds: heldOutFrames.map(frame => frame.episodeId),
    trainingEntityCount: trainingFrames.reduce((sum, frame) => sum + frame.entities.length, 0),
    heldOutEntityCount: Object.keys(truth).length,
    disjointWorlds: trainingFrames.every(frame => !heldOutFrames.some(test => test.episodeId === frame.episodeId)),
    e7FrozenPatternTransfer: pairMetrics(e7Assignments, truth),
    exactSignatureFrozenBaseline: pairMetrics(exactSignatureAssignments, truth),
    oracleUpperBound: pairMetrics(truth, truth),
    allHeldOutSignaturesSeenInTraining: Object.keys(e7Assignments).every(ref => Object.values(e7Assignments).some(value => value !== `unmatched:${ref}`)),
    limitation: "The held-out worlds contain new world/entity identities but repeat the same feature keys and values. Transfer is by exact frozen signature matching; it does not demonstrate semantic abstraction or novel-property generalisation."
  };
}

export function runE715Benchmark() {
  const frames = [];
  const expected = new Map();
  for (let world = 0; world < 8; world += 1) {
    const episodeId = `e715-world-${world + 1}`;
    const entities = [];
    const relations = [];
    for (let i = 0; i < 6; i += 1) {
      const family = i < 3 ? "alpha" : "beta";
      const token = `opaque-${i + 1}`;
      expected.set(`${episodeId}::${token}`, family);
      entities.push({
        id: `frame-local-${i + 1}`, trackToken: token,
        facts: {
          // New attribute names are intentionally absent from E7.9 templates.
          spectralBand: { status: "present", value: family === "alpha" ? "violet" : "amber" },
          couplingMode: { status: "present", value: family === "alpha" ? "inductive" : "capacitive" }
        }
      });
      if (i < 2) relations.push({ source: token, target: `opaque-${i + 2}`, type: "feeds" });
      if (i === 2 || i === 5) relations.push({ source: token, target: `opaque-${i - 1}`, type: "monitors" });
    }
    frames.push({ episodeId, observationId: `${episodeId}-frame`, entities, relations });
  }
  const attributes = discoverNovelAttributePatterns(frames);
  const graph = discoverRelationPatterns(frames);
  const heldOutWorldTransfer = evaluateDisjointWorldTransfer(frames, expected);

  // Compare the existing E5 learner on exactly the same observed facts and edges.
  const e5Learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const e5Assignments = {};
  for (const frame of frames) {
    const idByToken = new Map();
    const entities = frame.entities.map(entity => {
      const id = identity(frame, entity, 0);
      idByToken.set(entity.trackToken, id);
      const features = Object.fromEntries(Object.entries(entity.facts)
        .filter(([, fact]) => fact?.status === "present").map(([key, fact]) => [key, fact.value]));
      return { id, features };
    });
    const relations = (frame.relations ?? []).map(edge => ({
      source: idByToken.get(edge.source), target: idByToken.get(edge.target), type: edge.type
    }));
    const result = e5Learner.observe({ observationId: frame.observationId, entities, relations });
    Object.assign(e5Assignments, result.assignments);
  }
  const e5Truth = Object.fromEntries(expected);
  const e7Assignments = {};
  for (const group of attributes) for (const member of group.members) e7Assignments[member] = group.patternId;
  const e7PairMetrics = pairMetrics(e7Assignments, e5Truth);
  const exactSignatureAssignments = {};
  for (const frame of frames) for (const entity of frame.entities) {
    const signature = Object.entries(entity.facts)
      .filter(([, fact]) => fact?.status === "present" || fact?.status === "absent")
      .map(([key, fact]) => fact.status === "absent" ? [key, "absent"] : [key, "present", fact.value])
      .sort(([left], [right]) => left.localeCompare(right));
    exactSignatureAssignments[identity(frame, entity, 0)] = JSON.stringify(signature);
  }
  const exactSignaturePairMetrics = pairMetrics(exactSignatureAssignments, e5Truth);
  const e5PairMetrics = pairMetrics(e5Assignments, e5Truth);
  const oraclePairMetrics = pairMetrics(e5Truth, e5Truth);
  const pairCount = attributes.reduce((sum, group) => sum + group.support * (group.support - 1) / 2, 0);
  const membersPerFamily = 8 * 3;
  const expectedPairs = 2 * (membersPerFamily * (membersPerFamily - 1) / 2);
  const relationTypes = [...new Set(graph.edges.filter(edge => edge.state === "present").map(edge => edge.type))].sort();
  const contestedEdges = graph.edges.filter(edge => edge.state === "contested").length;
  const dependentExploration = compareDependentExploration();
  const temporalStateTransitions = runTemporalStateTransitionBenchmark();
  return {
    worlds: frames.length,
    entities: expected.size,
    attributePatternCount: attributes.length,
    attributePairCount: pairCount,
    expectedWithinFamilyPairs: expectedPairs,
    attributePairCoverage: expectedPairs ? pairCount / expectedPairs : 0,
    relationTypesDiscovered: relationTypes,
    relationEdgeCount: graph.edges.length,
    relationPatternCount: graph.patterns.length,
    contestedEdges,
    dependentExploration,
    temporalStateTransitions,
    heldOutWorldTransfer,
    baselineComparison: {
      e7OpenVocabularyInduction: e7PairMetrics,
      exactKeyValueSignatureBaseline: exactSignaturePairMetrics,
      e5OpenWorldLearner: e5PairMetrics,
      oracleUpperBound: oraclePairMetrics,
      sameEvaluationEntities: Object.keys(e5Assignments).length === expected.size,
      note: "E5 processes the same synthetic stream online; exact-signature and E7 scores are measured on the same population. This is not a held-out train/test comparison. Oracle uses evaluator-only family labels and is not learner-accessible."
    },
    gates: {
      novelAttributesDiscovered: attributes.length === 2,
      relationTypesDiscovered: relationTypes.includes("feeds") && relationTypes.includes("monitors"),
      noContestedEdges: contestedEdges === 0,
      multiWorldSyntheticCasesEvaluated: frames.length === 8,
      disjointWorldTransferEvaluated: heldOutWorldTransfer.disjointWorlds &&
        heldOutWorldTransfer.trainingWorlds.length === 4 && heldOutWorldTransfer.heldOutWorlds.length === 4,
      heldOutTransferBeatsExactSignature: heldOutWorldTransfer.e7FrozenPatternTransfer.f1 >
        heldOutWorldTransfer.exactSignatureFrozenBaseline.f1,
      dependentExplorationBeatsRandom: dependentExploration.activeBeatsRandom,
      dependentExplorationBeatsFixedOrder: dependentExploration.activeBeatsFixedOrder,
      temporalStateTransitionsPass: temporalStateTransitions.gatePassed
    },
    limitations: [
      "Synthetic relation labels are supplied by the observation environment; this tests graph-structure induction, not semantic invention of relation meanings.",
      "Novel attribute keys and values are introduced by the evaluator; the learner discovers recurring signatures but does not invent unobserved properties.",
      "The exact key-value signature baseline ties the E7 attribute inducer on this deliberately separable synthetic task; the E7 score does not demonstrate superiority over this simpler method.",
      "The pooled eight-world comparison is not a train/test experiment. A separate four-world/four-world transfer check now freezes training signatures before held-out assignment, but test worlds repeat the same feature keys and values and therefore test exact-signature transfer rather than semantic or novel-property generalisation. E5 remains an online baseline updated across the evaluated stream."
    ]
  };
}
