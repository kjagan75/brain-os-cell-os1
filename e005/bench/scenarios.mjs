const SCENARIOS = new Set([
  "stationary-noise",
  "reliable-contradiction",
  "distribution-shift",
  "transient-noise",
  "misleading-dependent-evidence",
  "context-definition-mismatch"
]);

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function sample(random, probability) {
  return random() < probability;
}

function probabilityFor(scenario, index, context) {
  if (scenario === "reliable-contradiction") return index < 30 ? 0.9 : 0.1;
  if (scenario === "distribution-shift") return index < 30 ? 0.9 : 0.65;
  if (scenario === "transient-noise" && index >= 20 && index < 25) return 0.1;
  if (scenario === "misleading-dependent-evidence" && index >= 30 && index < 45) return 0.1;
  if (scenario === "context-definition-mismatch") return context === "region-b" ? 0.1 : 0.9;
  return 0.9;
}

function observationMetadata(scenario, index) {
  if (scenario === "misleading-dependent-evidence" && index >= 30 && index < 45) {
    return {
      sourceId: `syndicated-copy-${index}`,
      lineageId: "single-origin-misleading-report",
      quality: 0.35,
      integrity: "unverified"
    };
  }
  if (scenario === "transient-noise" && index >= 20 && index < 25) {
    return { sourceId: `noisy-sensor-${index}`, lineageId: `sensor-lineage-${index}`, quality: 0.45, integrity: "verified" };
  }
  return {
    sourceId: `source-${index}`,
    lineageId: `independent-lineage-${index}`,
    quality: scenario === "reliable-contradiction" && index >= 30 ? 0.98 : 0.95,
    integrity: "verified"
  };
}

/**
 * Returns a strict learner/evaluator split. Only publicEpisode may be passed
 * to a learning policy. evaluation contains hidden labels and truth schedules.
 */
export function generateEpisode({ scenario, seed, steps = 60 } = {}) {
  if (!SCENARIOS.has(scenario)) throw new Error("unknown E005 scenario");
  if (!Number.isInteger(seed) || seed < 0) throw new Error("seed must be a non-negative integer");
  if (!Number.isInteger(steps) || steps < 1) throw new Error("steps must be a positive integer");

  const random = makeRandom(seed);
  const observations = [];
  const truth = [];
  for (let index = 0; index < steps; index += 1) {
    const context = scenario === "context-definition-mismatch" && index >= 30 ? "region-b" : "region-a";
    const p = probabilityFor(scenario, index, context);
    const value = sample(random, p);
    const metadata = observationMetadata(scenario, index);
    observations.push(Object.freeze({
      index,
      context,
      value,
      ...metadata,
      observedAt: 1_800_000_000_000 + seed * 1000 + index
    }));
    truth.push(Object.freeze({ index, context, probability: p }));
  }

  const publicEpisode = Object.freeze({
    episodeId: `${scenario}:${seed}`,
    initialBeliefs: Object.freeze({ "region-a": 0.9 }),
    observations: Object.freeze(observations)
  });
  const evaluation = Object.freeze({
    scenario,
    seed,
    truth: Object.freeze(truth),
    changePoints: Object.freeze(
      scenario === "reliable-contradiction" || scenario === "distribution-shift"
        ? [30]
        : scenario === "context-definition-mismatch" ? [30] : []
    )
  });
  return Object.freeze({ publicEpisode, evaluation });
}

export const SCENARIO_IDS = Object.freeze([...SCENARIOS]);
