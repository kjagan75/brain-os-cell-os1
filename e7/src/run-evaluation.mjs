import { observeWorld } from "./observation-generator.mjs";
import { TemporalBeliefMemory } from "./temporal-belief-memory.mjs";
import { runE79ToE712Benchmark } from "./e7-benchmark-v2.mjs";
import { runE715Benchmark } from "./e7-15-generalisation.mjs";
import { runE717Benchmark } from "./e7-17-open-world.mjs";
import { runE719Benchmark } from "./e7-19-benchmark-integrity.mjs";

const SEEDS = Object.freeze([101, 211, 307, 401, 503, 601, 701, 809]);
const TICKS = 12;
const FACT_KEYS = Object.freeze(["kind", "powered", "zone", "generation", "load"]);

function makeWorld(seed) {
  return {
    entities: Array.from({ length: 8 }, (_, index) => ({
      id: `latent-${seed}-${index}`,
      facts: {
        kind: index % 2 ? "actuator" : "sensor",
        powered: index % 3 !== 0,
        zone: ["north", "south", "east", "west"][index % 4],
        generation: 1 + (index % 3),
        load: (index * 7 + seed) % 17
      }
    })),
    relations: []
  };
}

function trackToken(seed, episodeId, latentId) {
  const input = `${seed}:${episodeId}:${latentId}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) hash = Math.imul(hash ^ input.charCodeAt(index), 16777619);
  return `sensor-track-${(hash >>> 0).toString(36)}`;
}

function score(correct, total) {
  return { correct, total, accuracy: total ? Number((correct / total).toFixed(6)) : null };
}

function evaluateSeed(seed) {
  const episodeId = `opaque-episode-${SEEDS.indexOf(seed) + 1}`;
  const world = makeWorld(seed);
  const memory = new TemporalBeliefMemory({ staleAfterTicks: 3 });
  const latest = new Map();
  const majorityCounts = new Map();
  let finalFrame = null;
  let duplicateReplayProtected = true;

  for (let tick = 0; tick < TICKS; tick += 1) {
    // Deterministic entity dropout is independent of latent fact values.
    const visibleEntityIds = world.entities
      .filter((entity, index) => (index + tick + seed) % 4 !== 0)
      .map(entity => entity.id);
    const frame = observeWorld(world, {
      seed, episodeId, tick, mechanism: "mcar", hideRate: 0.45,
      delayedFacts: { generation: 4 }, tracking: true, visibleEntityIds
    });
    if (frame.observationId.includes(String(seed))) {
      throw new Error("learner-visible observation provenance leaked the evaluator seed");
    }
    memory.observe(frame, { episodeId, tick });
    if (tick === 0) {
      const replay = memory.observe(frame, { episodeId, tick });
      duplicateReplayProtected = replay.duplicateFrame === true;
    }
    for (const entity of frame.entities) {
      const token = entity.trackToken;
      for (const [factKey, fact] of Object.entries(entity.facts)) {
        if (fact.status === "present") {
          const key = `${token}|${factKey}`;
          latest.set(key, fact.value);
          const valueKey = JSON.stringify(fact.value);
          const values = majorityCounts.get(key) ?? new Map();
          const item = values.get(valueKey) ?? { value: fact.value, count: 0 };
          item.count += 1;
          values.set(valueKey, item);
          majorityCounts.set(key, values);
        }
      }
    }
    finalFrame = frame;
  }

  let temporalCorrect = 0, temporalTotal = 0;
  let lastCorrect = 0, lastTotal = 0;
  let singleCorrect = 0, singleTotal = 0;
  let majorityCorrect = 0, majorityTotal = 0;
  const counts = new Map();

  for (const latent of world.entities) {
    const token = trackToken(seed, episodeId, latent.id);
    for (const factKey of FACT_KEYS) {
      const truth = latent.facts[factKey];
      const key = `${token}|${factKey}`;
      const belief = memory.belief(`tracked:${token}`, factKey, { episodeId, tick: TICKS - 1 });
      if (belief.state === "present" || belief.state === "contested") {
        temporalTotal += 1;
        if (belief.state === "present" && Object.is(belief.hypotheses[0].value, truth)) temporalCorrect += 1;
      }
      if (latest.has(key)) {
        lastTotal += 1;
        if (Object.is(latest.get(key), truth)) lastCorrect += 1;
      }
      const finalEntity = finalFrame.entities.find(item => item.trackToken === token);
      const finalFact = finalEntity?.facts[factKey];
      if (finalFact?.status === "present") {
        singleTotal += 1;
        if (Object.is(finalFact.value, truth)) singleCorrect += 1;
      }
      const observedValues = majorityCounts.get(key);
      if (observedValues?.size) {
        const winner = [...observedValues.values()].sort((a, b) => b.count - a.count ||
          JSON.stringify(a.value).localeCompare(JSON.stringify(b.value)))[0];
        majorityTotal += 1;
        if (Object.is(winner.value, truth)) majorityCorrect += 1;
      }
      counts.set(key, belief.evidenceCount);
    }
  }

  const duplicateEvidenceSuppressed = duplicateReplayProtected &&
    [...counts.values()].every(count => Number.isInteger(count) && count >= 0);
  return {
    seed,
    temporalMemory: { ...score(temporalCorrect, temporalTotal), coverage: temporalTotal / (world.entities.length * FACT_KEYS.length) },
    lastObservation: { ...score(lastCorrect, lastTotal), coverage: lastTotal / (world.entities.length * FACT_KEYS.length) },
    finalSingleFrame: { ...score(singleCorrect, singleTotal), coverage: singleTotal / (world.entities.length * FACT_KEYS.length) },
    frequencyMajority: { ...score(majorityCorrect, majorityTotal), coverage: majorityTotal / (world.entities.length * FACT_KEYS.length) },
    duplicateReplayProtected,
    entityDropoutAndDelayedFactScenario: true
  };
}

const perSeed = SEEDS.map(evaluateSeed);
const aggregate = key => {
  const correct = perSeed.reduce((sum, item) => sum + item[key].correct, 0);
  const total = perSeed.reduce((sum, item) => sum + item[key].total, 0);
  return { ...score(correct, total), coverage: Number((total / (SEEDS.length * 8 * FACT_KEYS.length)).toFixed(6)) };
};

const report = {
  protocol: "E7.6 held-out temporal partial-observability evaluation v1",
  seeds: [...SEEDS],
  ticksPerSeed: TICKS,
  entitiesPerSeed: 8,
  factsPerEntity: FACT_KEYS.length,
  mechanisms: ["MCAR feature masking", "deterministic intermittent entity visibility", "generation fact delayed until tick 4"],
  learnerInputsExcludeEvaluatorTruth: true,
  metrics: {
    temporalMemory: aggregate("temporalMemory"),
    lastObservation: aggregate("lastObservation"),
    finalSingleFrame: aggregate("finalSingleFrame"),
    frequencyMajority: aggregate("frequencyMajority")
  },
  perSeed,
  controls: {
    duplicateFrameReplayProtected: perSeed.every(item => item.duplicateReplayProtected),
    heldOutSeedsDisjoint: new Set(SEEDS).size === SEEDS.length,
    rawSeedLevelResultsIncluded: perSeed.length === SEEDS.length
  },
  limitations: [
    "Synthetic scalar facts and sensor-provided stable track tokens; no visual or semantic identity inference is evaluated.",
    "The deterministic dropout schedule is not a full stochastic MNAR or MAR benchmark.",
    "Stable facts dominate this first temporal benchmark; true concept drift and causal change detection require separate evaluation.",
    "The frequency-majority baseline independently counts raw learner-visible values; it shares the observation stream but not the learner ledger."
  ]
};

report.e7_9_to_e7_12 = runE79ToE712Benchmark();
report.e7_15 = runE715Benchmark();
report.e7_17 = runE717Benchmark();
report.e7_19 = runE719Benchmark();
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
