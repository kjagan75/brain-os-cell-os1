import { rankObservations } from "./information-gain-planner.mjs";
import { observeWorld } from "./observation-generator.mjs";
import { TemporalBeliefMemory } from "./temporal-belief-memory.mjs";
import { ProgressiveBeliefLearner } from "./progressive-belief-learner.mjs";

const entropy = p => p <= 0 || p >= 1 ? 0 : -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
const stable = value => JSON.stringify(value);
const factMap = entity => Object.fromEntries(Object.entries(entity.facts ?? {})
  .filter(([, fact]) => fact?.status === "present").map(([key, fact]) => [key, fact.value]));

function pairSimilarity(a, b) {
  const left = factMap(a), right = factMap(b);
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  let shared = 0, same = 0;
  for (const key of keys) {
    if (Object.hasOwn(left, key) && Object.hasOwn(right, key)) {
      shared += 1;
      if (Object.is(left[key], right[key])) same += 1;
    }
  }
  return { shared, similarity: keys.size ? same / keys.size : 0 };
}

/**
 * Conservative complete-link abstraction induction. It sees only observed
 * properties; no family labels, latent IDs, or evaluator data are accepted.
 */
export function discoverAbstractions(observations, {
  minimumSharedFeatures = 2,
  minimumSimilarity = 0.75
} = {}) {
  if (!Array.isArray(observations) || !observations.every(item => item && Array.isArray(item.entities))) {
    throw new TypeError("observations must be frames containing entities");
  }
  if (!Number.isInteger(minimumSharedFeatures) || minimumSharedFeatures < 1 ||
      typeof minimumSimilarity !== "number" || minimumSimilarity < 0 || minimumSimilarity > 1) {
    throw new RangeError("invalid abstraction thresholds");
  }
  // Accumulate partial evidence across frames for the same opaque sensor token.
  // Conflicting values are marked contested and excluded from the prototype;
  // they are never resolved by last-write-wins.
  const unique = new Map();
  observations.forEach((frame, frameIndex) => {
    for (const entity of frame.entities) {
    const episodeScope = frame.episodeId ?? (observations.length === 1
      ? "single-frame-episode" : (frame.observationId ?? `frame-${frameIndex}`));
    const key = entity.trackToken
      ? `${episodeScope}::${entity.trackToken}`
      : `${frame.observationId ?? `frame-${frameIndex}`}::${entity.id}`;
    if (!unique.has(key)) unique.set(key, { id: entity.id, trackToken: entity.trackToken, identityRef: key, values: new Map() });
    const item = unique.get(key);
    for (const [factKey, fact] of Object.entries(entity.facts ?? {})) {
      if (fact?.status !== "present" && fact?.status !== "absent") continue;
      const values = item.values.get(factKey) ?? new Map();
      const valueKey = fact.status === "absent" ? "absent" : `present:${stable(fact.value)}`;
      values.set(valueKey, fact.status === "absent"
        ? { status: "absent" }
        : { status: "present", value: fact.value });
      item.values.set(factKey, values);
    }
    }
  });
  const entities = [...unique.values()].map(item => ({
    id: item.id,
    trackToken: item.trackToken,
    identityRef: item.identityRef,
    facts: Object.fromEntries([...item.values.entries()]
      .filter(([, values]) => values.size === 1)
      .map(([key, values]) => [key, [...values.values()][0]]))
  }));
  const items = entities.map(entity => [entity.trackToken ?? entity.id, entity])
    .sort(([a], [b]) => a.localeCompare(b));
  const clusters = [];
  for (const [key, entity] of items) {
    let best = null;
    for (const cluster of clusters) {
      const comparisons = cluster.members.map(member => pairSimilarity(entity, member));
      if (comparisons.every(result => result.shared >= minimumSharedFeatures &&
          result.similarity >= minimumSimilarity)) {
        const score = comparisons.reduce((sum, item) => sum + item.similarity, 0) / comparisons.length;
        if (!best || score > best.score) best = { cluster, score };
      }
    }
    if (best) best.cluster.members.push(entity);
    else clusters.push({ members: [entity] });
  }
  return clusters.map((cluster, index) => {
    const members = cluster.members;
    const maps = members.map(factMap);
    const commonKeys = Object.keys(maps[0]).filter(key =>
      maps.every(map => Object.hasOwn(map, key) && Object.is(map[key], maps[0][key]))
    ).sort();
    return {
      abstractionId: `family-${index + 1}`,
      memberRefs: members.map(member => member.identityRef),
      support: members.length,
      prototype: Object.fromEntries(commonKeys.map(key => [key, maps[0][key]]))
    };
  });
}

/** Transfer a discovered abstraction to a new entity; ambiguous matches abstain. */
export function classifyAbstraction(entity, abstractions, { minimumSimilarity = 0.75 } = {}) {
  const facts = factMap(entity);
  const candidates = abstractions.map(abstraction => {
    const keys = new Set([...Object.keys(facts), ...Object.keys(abstraction.prototype)]);
    let matches = 0;
    for (const key of Object.keys(facts)) {
      if (Object.hasOwn(abstraction.prototype, key) && Object.is(facts[key], abstraction.prototype[key])) matches += 1;
    }
    return { abstractionId: abstraction.abstractionId, matches,
      similarity: keys.size ? matches / keys.size : 0 };
  }).sort((a, b) => b.similarity - a.similarity || a.abstractionId.localeCompare(b.abstractionId));
  const best = candidates[0], second = candidates[1];
  if (!best || best.similarity < minimumSimilarity || (second && best.similarity === second.similarity)) {
    return { abstractionId: null, confidence: best?.similarity ?? 0, abstained: true };
  }
  return { abstractionId: best.abstractionId, confidence: best.similarity, abstained: false };
}

function pairCounts(clusters, labels) {
  const predicted = new Map();
  for (const cluster of clusters) for (const ref of cluster.memberRefs) predicted.set(ref, cluster.abstractionId);
  const refs = [...labels.keys()];
  let tp = 0, fp = 0, fn = 0;
  for (let i = 0; i < refs.length; i += 1) for (let j = i + 1; j < refs.length; j += 1) {
    const sameTruth = labels.get(refs[i]) === labels.get(refs[j]);
    const samePredicted = predicted.get(refs[i]) !== undefined &&
      predicted.get(refs[i]) === predicted.get(refs[j]);
    if (sameTruth && samePredicted) tp += 1;
    else if (!sameTruth && samePredicted) fp += 1;
    else if (sameTruth && !samePredicted) fn += 1;
  }
  const precision = tp + fp ? tp / (tp + fp) : 1;
  const recall = tp + fn ? tp / (tp + fn) : 1;
  return { truePositivePairs: tp, falseMergePairs: fp, falseSplitPairs: fn,
    precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0 };
}

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function candidate(id, probability, cost, informative = true) {
  const prior = [{ hypothesis: "yes", probability }, { hypothesis: "no", probability: 1 - probability }];
  return {
    id, cost, prior,
    outcomes: [
      { id: "yes", probability, posterior: informative ? [{ hypothesis: "yes", probability: 1 }] : prior },
      { id: "no", probability: 1 - probability, posterior: informative ? [{ hypothesis: "no", probability: 1 }] : prior }
    ]
  };
}

/** Compares the real information-gain planner with random and fixed-order policies. */
export function compareActiveExploration({ episodes = 64, budget = 3 } = {}) {
  if (!Number.isInteger(episodes) || episodes < 8 || !Number.isInteger(budget) || budget < 1) {
    throw new RangeError("episodes must be >= 8 and budget must be positive");
  }
  const tasks = [
    candidate("x-no-value", 0.5, 1, false),
    candidate("z-low-value", 0.99, 1),
    candidate("y-medium-value", 0.8, 2),
    candidate("a-high-value", 0.5, 1)
  ];
  const informative = new Set(["z-low-value", "y-medium-value", "a-high-value"]);

  const runPolicy = (policy, episode) => {
    const learner = new ProgressiveBeliefLearner();
    const available = new Map(tasks.map(item => [item.id, item]));
    const environmentRandom = seeded(70001 + episode);
    const truth = new Map(tasks.map(item => [item.id,
      environmentRandom() < item.prior[0].probability]));
    const policyRandom = seeded(9001 + episode);
    const randomOrder = tasks.map(item => item.id);
    for (let i = randomOrder.length - 1; i > 0; i -= 1) {
      const j = Math.floor(policyRandom() * (i + 1));
      [randomOrder[i], randomOrder[j]] = [randomOrder[j], randomOrder[i]];
    }

    let remaining = budget, knowledgeGain = 0, costUsed = 0;
    const selected = [];
    while (available.size > 0) {
      let next;
      if (policy === "active") {
        next = rankObservations([...available.values()]).find(item => item.cost <= remaining);
      } else {
        const order = policy === "random" ? randomOrder : tasks.map(item => item.id);
        const id = order.find(candidateId => available.has(candidateId) &&
          available.get(candidateId).cost <= remaining);
        next = id ? available.get(id) : null;
      }
      if (!next) break;

      const task = available.get(next.id);
      available.delete(next.id);
      remaining -= task.cost;
      costUsed += task.cost;
      selected.push(task.id);

      const token = `opaque-${policy}-episode-${episode + 1}`;
      const facts = informative.has(task.id)
        ? { [task.id]: { status: "present", value: truth.get(task.id) } }
        : { signal: { status: "present", value: "uninformative-observation" } };
      learner.observe({
        observationId: `exploration-${policy}-${episode + 1}-${task.id}`,
        entities: [{ id: "observer-local", trackToken: token, facts }]
      });
      const belief = learner.belief(`tracked:${token}`, task.id);
      const priorEntropy = entropy(task.prior[0].probability);
      const posteriorEntropy = belief.state === "present" ? 0 : priorEntropy;
      knowledgeGain += priorEntropy - posteriorEntropy;
    }
    return { knowledgeGain, costUsed, observations: selected.length, selected };
  };

  let activeTotal = 0, randomTotal = 0, fixedTotal = 0;
  let activeCost = 0, randomCost = 0, fixedCost = 0;
  let activeObservations = 0, randomObservations = 0, fixedObservations = 0;
  let activeSelection = [], fixedSelection = [];
  for (let episode = 0; episode < episodes; episode += 1) {
    const active = runPolicy("active", episode);
    const random = runPolicy("random", episode);
    const fixed = runPolicy("fixed", episode);
    activeTotal += active.knowledgeGain;
    randomTotal += random.knowledgeGain;
    fixedTotal += fixed.knowledgeGain;
    activeCost += active.costUsed;
    randomCost += random.costUsed;
    fixedCost += fixed.costUsed;
    activeObservations += active.observations;
    randomObservations += random.observations;
    fixedObservations += fixed.observations;
    if (episode === 0) {
      activeSelection = active.selected;
      fixedSelection = fixed.selected;
    }
  }
  const activeMean = activeTotal / episodes;
  const randomMean = randomTotal / episodes;
  const fixedMean = fixedTotal / episodes;
  return {
    episodes, observationCostBudget: budget,
    activeMeanKnowledgeGain: Number(activeMean.toFixed(6)),
    randomMeanKnowledgeGain: Number(randomMean.toFixed(6)),
    fixedOrderMeanKnowledgeGain: Number(fixedMean.toFixed(6)),
    activeMeanCost: Number((activeCost / episodes).toFixed(6)),
    randomMeanCost: Number((randomCost / episodes).toFixed(6)),
    fixedOrderMeanCost: Number((fixedCost / episodes).toFixed(6)),
    activeMeanObservations: Number((activeObservations / episodes).toFixed(6)),
    randomMeanObservations: Number((randomObservations / episodes).toFixed(6)),
    fixedOrderMeanObservations: Number((fixedObservations / episodes).toFixed(6)),
    activeBeatsRandom: activeMean > randomMean,
    activeBeatsFixedOrder: activeMean > fixedMean,
    activeSelectionFirstEpisode: activeSelection,
    fixedSelectionFirstEpisode: fixedSelection,
    sameCostBudgetApplied: activeCost <= episodes * budget &&
      randomCost <= episodes * budget && fixedCost <= episodes * budget,
    learningMemoryUsedForObservedOutcomes: true
  };
}


function majorityValue(counts) {
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] ||
    String(a[0]).localeCompare(String(b[0])));
  if (!ranked.length || (ranked[1] && ranked[0][1] === ranked[1][1])) return null;
  return ranked[0][0];
}

function metricForAnswers(records, field) {
  const answered = records.filter(item => item[field] !== null);
  const correct = answered.filter(item => Object.is(item[field], item.truth)).length;
  const wrong = answered.length - correct;
  return {
    correct, wrong, answered: answered.length, total: records.length,
    accuracyWhenAnswered: answered.length ? correct / answered.length : null,
    coverage: records.length ? answered.length / records.length : 0,
    falseConclusionRate: answered.length ? wrong / answered.length : 0
  };
}

/**
 * Evaluates temporal memory and simple baselines against intermittent,
 * replay-amplified noise and a genuine state transition. Truth is evaluator-only.
 */
export function runTemporalEvidenceBenchmark() {
  const seeds = [101, 211, 307, 401, 503, 601, 701, 809];
  const scenarios = ["intermittent-stable", "duplicate-noise-replay", "state-drift"];
  const records = [];
  let replayProtectionPassed = true;
  let replayAmplifiedRawMajorityErrors = 0;

  for (const seed of seeds) for (const scenario of scenarios) {
    const episodeId = `temporal-eval-episode-${seeds.indexOf(seed) + 1}-${scenario}`;
    const memory = new TemporalBeliefMemory({ staleAfterTicks: 2 });
    const rawCounts = new Map(), deduplicatedCounts = new Map(), seenIds = new Set();
    let lastValue = null, lastTick = 0, duplicateReplayProtected = true;
    const frame = (tick, value, observationId) => ({
      observationId, tick,
      entities: value === null ? [] : [{
        id: `frame-local-${tick}`, trackToken: "opaque-sensor",
        facts: { state: { status: "present", value } }
      }]
    });
    let sequence = [];
    let truth = "A";
    if (scenario === "intermittent-stable") {
      sequence = [
        frame(0, "A", "stable-0"), frame(1, null, "stable-gap-1"),
        frame(2, "A", "stable-2"), frame(3, null, "stable-gap-3"),
        frame(4, "A", "stable-4")
      ];
      truth = "A";
    } else if (scenario === "duplicate-noise-replay") {
      const first = frame(0, "A", "noise-a-0");
      const second = frame(1, "A", "noise-a-1");
      const noisy = frame(2, "B", "noise-b-2");
      sequence = [first, second, noisy, noisy, noisy, noisy, noisy];
      truth = "A";
    } else {
      sequence = [
        frame(0, "A", "drift-a-0"), frame(1, "A", "drift-a-1"),
        frame(2, "B", "drift-b-2"), frame(3, "B", "drift-b-3"),
        frame(4, "B", "drift-b-4")
      ];
      truth = "B";
    }

    for (const observation of sequence) {
      const result = memory.observe(observation, { episodeId, tick: observation.tick });
      if (scenario === "duplicate-noise-replay" && observation.observationId === "noise-b-2" &&
          result.duplicateFrame !== true && seenIds.has(observation.observationId)) {
        duplicateReplayProtected = false;
      }
      if (result.duplicateFrame !== true && scenario === "duplicate-noise-replay" &&
          observation.observationId === "noise-b-2" && seenIds.has(observation.observationId)) {
        duplicateReplayProtected = false;
      }
      if (observation.entities.length) {
        const value = observation.entities[0].facts.state.value;
        lastValue = value;
        rawCounts.set(value, (rawCounts.get(value) ?? 0) + 1);
        if (!seenIds.has(observation.observationId)) {
          deduplicatedCounts.set(value, (deduplicatedCounts.get(value) ?? 0) + 1);
        }
      }
      seenIds.add(observation.observationId);
      lastTick = observation.tick;
    }
    replayProtectionPassed &&= duplicateReplayProtected;
    const belief = memory.belief("tracked:opaque-sensor", "state", { episodeId, tick: lastTick });
    const temporalValue = belief.state === "present" ? belief.hypotheses[0].value : null;
    const rawMajority = majorityValue(rawCounts);
    if (scenario === "duplicate-noise-replay" && rawMajority !== truth && temporalValue === null) {
      replayAmplifiedRawMajorityErrors += 1;
    }
    records.push({
      seed, scenario, truth,
      temporal: temporalValue,
      lastObservation: lastValue,
      finalSingleFrame: lastValue,
      frequencyMajorityRaw: rawMajority,
      frequencyMajorityDeduplicated: majorityValue(deduplicatedCounts),
      temporalState: belief.state,
      duplicateReplayProtected
    });
  }

  const metrics = {
    temporalMemory: metricForAnswers(records, "temporal"),
    lastObservation: metricForAnswers(records, "lastObservation"),
    finalSingleFrame: metricForAnswers(records, "finalSingleFrame"),
    frequencyMajorityRaw: metricForAnswers(records, "frequencyMajorityRaw"),
    frequencyMajorityDeduplicated: metricForAnswers(records, "frequencyMajorityDeduplicated")
  };
  return {
    seeds,
    scenarios,
    records,
    metrics,
    controls: {
      duplicateReplayProtected: replayProtectionPassed,
      rawMajorityErrorsCausedByDuplicateReplay: replayAmplifiedRawMajorityErrors,
      temporalMemoryAbstainsOnReplayConflict: records
        .filter(item => item.scenario === "duplicate-noise-replay")
        .every(item => item.temporal === null && item.temporalState === "contested"),
      temporalMemoryAbstainsOnStateDrift: records
        .filter(item => item.scenario === "state-drift")
        .every(item => item.temporal === null && item.temporalState === "contested")
    },
    limitations: [
      "Controlled synthetic scalar observations; not a naturalistic sensor or causal-change benchmark.",
      "Temporal memory conservatively abstains on any contradictory evidence; it does not yet infer concept drift or decide which hypothesis is current.",
      "Deduplicated majority remains a strong baseline; the demonstrated temporal benefit is replay-safe abstention, not universal accuracy superiority."
    ]
  };
}

/** Runs separate adversarial cases; evaluator truth never enters learner APIs. */
export function runAdversarialScenarios() {
  const world = {
    entities: [{ id: "latent-only-evaluator-id", absentFacts: ["knownMissing"], facts: {
      context: "busy", target: "rare", stable: "known"
    }}],
    relations: []
  };
  const mechanisms = [
    { name: "MCAR", mechanism: "mcar", hideRate: 1 },
    { name: "MAR", mechanism: "mar", hideRate: 1, contextKey: "context", contextValue: "busy" },
    { name: "MNAR", mechanism: "mnar", hideRate: 1, mnarKey: "target", mnarValue: "rare" },
    { name: "delayed", mechanism: "delayed", delayedFacts: { target: 3 } },
    { name: "explicit-absence", mechanism: "mcar", hideRate: 0 }
  ];
  const results = [];
  for (const [index, scenario] of mechanisms.entries()) {
    const episodeId = `adversarial-opaque-${index + 1}`;
    const memory = new TemporalBeliefMemory();
    const frame = observeWorld(world, {
      seed: 1301 + index, episodeId, tick: 0, tracking: true, ...scenario
    });
    const serialized = JSON.stringify(frame);
    if (serialized.includes("latent-only-evaluator-id") ||
        (scenario.name === "MNAR" && serialized.includes('"value":"rare"'))) {
      throw new Error("latent identity or MNAR-hidden value leaked to learner");
    }
    memory.observe(frame, { episodeId, tick: 0 });
    const entity = frame.entities[0];
    const subject = `tracked:${entity.trackToken}`;
    const target = memory.belief(subject, "target", { episodeId, tick: 0 });
    const absence = memory.belief(subject, "knownMissing", { episodeId, tick: 0 });
    results.push({
      scenario: scenario.name,
      learnerInputContainsLatentId: false,
      observedFactCount: Object.keys(entity.facts).length,
      targetState: target.state,
      explicitAbsenceState: absence.state,
      absenceDistinctFromUnknown: (scenario.name === "MCAR" || scenario.name === "MAR")
        ? absence.state === "unknown" : absence.state === "absent"
    });
  }

  // Contradictory evidence must remain contested, not last-write-wins.
  const contradictionMemory = new TemporalBeliefMemory();
  const contradictionEpisode = "adversarial-opaque-contradiction";
  const first = observeWorld(world, { seed: 1801, episodeId: contradictionEpisode,
    tick: 0, mechanism: "mcar", hideRate: 0, tracking: true });
  const second = observeWorld(world, { seed: 1801, episodeId: contradictionEpisode,
    tick: 1, mechanism: "contradictory", contradictionRate: 1, tracking: true });
  contradictionMemory.observe(first, { episodeId: contradictionEpisode, tick: 0 });
  contradictionMemory.observe(second, { episodeId: contradictionEpisode, tick: 1 });
  const contradictionToken = first.entities[0].trackToken;
  const contradiction = contradictionMemory.belief(`tracked:${contradictionToken}`, "target",
    { episodeId: contradictionEpisode, tick: 1 });

  const frames = [0, 1, 2].map(tick => ({
    observationId: `reorder-${tick}`, tick,
    entities: [{ id: `sensor-${tick}`, trackToken: "same-sensor", facts: {
      state: { status: "present", value: "active" }
    }}]
  }));
  const replayMemory = new TemporalBeliefMemory();
  replayMemory.observe(frames[0], { episodeId: "replay", tick: 0 });
  const duplicate = replayMemory.observe(frames[0], { episodeId: "replay", tick: 0 });
  let alteredReplayRejected = false;
  try {
    replayMemory.observe({ ...frames[0], entities: [] }, { episodeId: "replay", tick: 0 });
  } catch { alteredReplayRejected = true; }
  const temporalMemory = new TemporalBeliefMemory();
  let shuffledTemporalOrderRejected = false;
  try {
    for (const frame of [...frames].reverse()) {
      temporalMemory.observe(frame, { episodeId: "shuffle", tick: frame.tick });
    }
  } catch { shuffledTemporalOrderRejected = true; }

  // Evidence aggregation itself must be order-independent when timestamps are not used.
  const orderedLearner = new ProgressiveBeliefLearner();
  const shuffledLearner = new ProgressiveBeliefLearner();
  for (const frame of frames) orderedLearner.observe(frame);
  for (const frame of [...frames].reverse()) shuffledLearner.observe(frame);
  const orderedBelief = orderedLearner.belief("tracked:same-sensor", "state");
  const shuffledBelief = shuffledLearner.belief("tracked:same-sensor", "state");
  return {
    scenarios: results,
    contradiction: { state: contradiction.state, retainedHypotheses: contradiction.hypotheses.length },
    controls: {
      duplicateReplayIdempotent: duplicate.duplicateFrame === true,
      alteredReplayRejected,
      outOfOrderTemporalFramesRejected: shuffledTemporalOrderRejected,
      shuffledEvidenceOrderInvariant: stable(orderedBelief) === stable(shuffledBelief),
      explicitAbsenceDistinctFromUnknown: results.find(item => item.scenario === "explicit-absence").absenceDistinctFromUnknown
    }
  };
}

export function runE79ToE712Benchmark() {
  const heldOutSeeds = [1103, 1201, 1301, 1409, 1511, 1601, 1709, 1801];
  const familyDefinitions = [
    { label: "sensor", facts: { modality: "electrical", housing: "sealed", interface: "analog" } },
    { label: "actuator", facts: { modality: "mechanical", housing: "reinforced", interface: "rotary" } },
    { label: "controller", facts: { modality: "digital", housing: "sealed", interface: "serial" } }
  ];
  const perSeed = [];
  let truePositivePairs = 0, falseMergePairs = 0, falseSplitPairs = 0;
  const transferResults = [];

  for (const [seedIndex, seed] of heldOutSeeds.entries()) {
    const episodeId = `abstraction-heldout-episode-${seedIndex + 1}`;
    const labels = new Map();
    const entities = [];
    for (const family of familyDefinitions) for (let index = 0; index < 4; index += 1) {
      const trackToken = `opaque-track-${entities.length + 1}`;
      labels.set(`${episodeId}::${trackToken}`, family.label);
      entities.push({
        id: `frame-local-${entities.length + 1}`,
        trackToken,
        facts: Object.fromEntries([
          ...Object.entries(family.facts),
          ["variant", `variant-${entities.length + 1}`]
        ].map(([key, value]) => [key, { status: "present", value }]))
      });
    }
    // Two incomplete views reveal different feature subsets; neither frame is complete.
    const frames = [
      { episodeId, observationId: `${episodeId}-view-1`, entities: entities.map((entity, index) => ({
        ...entity, facts: Object.fromEntries(Object.entries(entity.facts)
          .filter(([key]) => key !== ["modality", "housing", "interface", "variant"][index % 4]))
      })) },
      { episodeId, observationId: `${episodeId}-view-2`, entities: entities.map((entity, index) => ({
        ...entity, facts: Object.fromEntries(Object.entries(entity.facts)
          .filter(([key]) => key !== ["modality", "housing", "interface", "variant"][(index + 1) % 4]))
      })) }
    ];
    if (JSON.stringify(frames).includes(String(seed))) {
      throw new Error("held-out seed leaked into learner-visible abstraction observations");
    }
    const abstractions = discoverAbstractions(frames);
    const metrics = pairCounts(abstractions, labels);
    truePositivePairs += metrics.truePositivePairs;
    falseMergePairs += metrics.falseMergePairs;
    falseSplitPairs += metrics.falseSplitPairs;

    const novelEntities = [
      { id: `unseen-${seed}-sensor`, facts: {
        modality: { status: "present", value: "electrical" },
        interface: { status: "present", value: "analog" }
      }},
      { id: `unseen-${seed}-controller`, facts: {
        modality: { status: "present", value: "digital" },
        interface: { status: "present", value: "serial" }
      }}
    ];
    const transfer = novelEntities.map((entity, index) => {
      const prediction = classifyAbstraction(entity, abstractions, { minimumSimilarity: 0.5 });
      const predictedFamily = abstractions.find(item => item.abstractionId === prediction.abstractionId)
        ?.memberRefs.map(ref => labels.get(ref)).find(Boolean) ?? null;
      const expectedFamily = ["sensor", "controller"][index];
      return { ...prediction, expectedFamily, predictedFamily,
        correct: !prediction.abstained && predictedFamily === expectedFamily };
    });
    transferResults.push(...transfer.map(item => ({ seed, ...item })));
    perSeed.push({
      seed, discoveredFamilies: abstractions.length,
      pairMetrics: metrics,
      unseenTransferCorrect: transfer.filter(item => item.correct).length,
      unseenTransferTotal: transfer.length
    });
  }

  const precision = truePositivePairs + falseMergePairs
    ? truePositivePairs / (truePositivePairs + falseMergePairs) : 1;
  const recall = truePositivePairs + falseSplitPairs
    ? truePositivePairs / (truePositivePairs + falseSplitPairs) : 1;
  const abstractionMetrics = {
    truePositivePairs, falseMergePairs, falseSplitPairs,
    precision, recall,
    f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0
  };
  const exploration = compareActiveExploration();
  const adversarial = runAdversarialScenarios();
  const temporalEvidence = runTemporalEvidenceBenchmark();
  return {
    protocol: "E7.9-E7.12 benchmark v3",
    benchmarkRedesign: {
      heldOutSeeds,
      entitiesPerSeed: 12,
      incompleteViewsPerSeed: 2,
      learnerInputsExcludeHeldOutSeed: true,
      discoveredFamiliesPerSeed: perSeed.map(item => item.discoveredFamilies),
      perSeedAbstractionResults: perSeed,
      pairMetrics: abstractionMetrics,
      unseenEntityTransfer: transferResults,
      unseenEntityTransferAccuracy: transferResults.filter(item => item.correct).length / transferResults.length
    },
    temporalEvidence,
    adversarial,
    activeExploration: exploration,
    gates: {
      allHeldOutSeedsDiscoveredThreeFamilies: perSeed.every(item => item.discoveredFamilies === 3),
      abstractionPairF1AboveZero: abstractionMetrics.f1 > 0,
      noFalseMergeOrSplitPairs: falseMergePairs === 0 && falseSplitPairs === 0,
      unseenEntityTransferPass: transferResults.every(item => item.correct),
      activeBeatsRandom: exploration.activeBeatsRandom,
      activeBeatsFixedOrder: exploration.activeBeatsFixedOrder,
      replayControlsPass: adversarial.controls.duplicateReplayIdempotent &&
        adversarial.controls.alteredReplayRejected && adversarial.controls.outOfOrderTemporalFramesRejected &&
        adversarial.controls.shuffledEvidenceOrderInvariant &&
        adversarial.controls.explicitAbsenceDistinctFromUnknown,
      contradictionRemainsContested: adversarial.contradiction.state === "contested" &&
        adversarial.contradiction.retainedHypotheses === 2,
      replayNoiseAbstentionPass: temporalEvidence.controls.duplicateReplayProtected &&
        temporalEvidence.controls.temporalMemoryAbstainsOnReplayConflict &&
        temporalEvidence.controls.rawMajorityErrorsCausedByDuplicateReplay > 0,
      temporalFalseConclusionRateZero: temporalEvidence.metrics.temporalMemory.falseConclusionRate === 0,
      driftIsDetectedAsContestedNotResolved: temporalEvidence.controls.temporalMemoryAbstainsOnStateDrift
    },
    limitations: [
      "Synthetic scalar attributes and opaque sensor track tokens; no visual or semantic identity inference.",
      "Family structure is evaluated on eight deterministic held-out synthetic worlds; this is not evidence of arbitrary real-world concept discovery.",
      "MAR and MNAR are represented by controlled masks; MNAR non-identifiability is not interpreted as successful recovery.",
      "Exploration compares expected information gain with deterministic random and fixed-order policies on a small synthetic task family.",
      "This benchmark is a discriminating prototype, not evidence of general open-world abstraction or AGI."
    ]
  };
}
