import { NonlinearLearner } from "./learner.mjs";
import { ACTIONS, FULL_FEATURES, LINEAR_FEATURES, makeRng, makeWorld, makeHeldOut } from "./world.mjs";

function mae(learner, records) {
  let total = 0;
  for (const row of records) {
    const prediction = learner.predict(row.state, row.action);
    total += prediction.reduce((sum, value, i) => sum + Math.abs(value - row.next[i]), 0) / 2;
  }
  return total / records.length;
}

function supportF1(predicted, actual) {
  const p = new Set(predicted);
  const a = new Set(actual);
  const tp = [...p].filter(x => a.has(x)).length;
  const precision = p.size ? tp / p.size : 0;
  const recall = a.size ? tp / a.size : 0;
  return precision + recall ? 2 * precision * recall / (precision + recall) : 0;
}

function train(seed, policy, budget, learner = new NonlinearLearner()) {
  const world = makeWorld(seed);
  const random = makeRng(seed + 7001);
  for (let i = 0; i < budget; i++) {
    const state = world.initialState();
    const action = policy === "information-gain"
      ? learner.selectAction(state)
      : ACTIONS[Math.floor(random() * ACTIONS.length)];
    learner.observe(state, action, world.transition(state, action));
  }
  return learner;
}

function shiftAdaptation(seed, budget = 100) {
  const warm = train(seed + 9000, "information-gain", 500);
  const cold = new NonlinearLearner();
  warm.covariance = warm.covariance.map((row, i) => row.map((_, j) => i === j ? 2 : 0));
  warm.forgetting = 0.97;
  cold.covariance = cold.covariance.map((row, i) => row.map((_, j) => i === j ? 2 : 0));
  cold.forgetting = 0.97;
  const changed = makeWorld(seed + 12000, true);
  const random = makeRng(seed + 15000);
  for (let i = 0; i < budget; i++) {
    const state = changed.initialState();
    const action = ACTIONS[Math.floor(random() * ACTIONS.length)];
    const next = changed.transition(state, action);
    warm.observe(state, action, next);
    cold.observe(state, action, next);
  }
  const heldOut = makeHeldOut(seed + 18000, 300, true);
  return { warm: mae(warm, heldOut), cold: mae(cold, heldOut) };
}

export function runBenchmark(seedCount = 20, budget = 500) {
  const rows = [];
  for (let seed = 1; seed <= seedCount; seed++) {
    const nonlinear = train(seed, "information-gain", budget);
    const random = train(seed, "random", budget);
    const linear = train(seed, "information-gain", budget, new NonlinearLearner({ featureIndices: LINEAR_FEATURES }));
    const heldOut = makeHeldOut(seed + 30000, 300);
    const truth = ["x0", "x1", "action", "x0_sq", "x0_x1", "x0_action"];
    const shift = shiftAdaptation(seed);
    rows.push({
      seed,
      nonlinearMae: mae(nonlinear, heldOut),
      randomMae: mae(random, heldOut),
      linearMae: mae(linear, heldOut),
      mechanismF1: supportF1(nonlinear.mechanismSupport(), truth),
      shiftWarmMae: shift.warm,
      shiftColdMae: shift.cold,
      actionCounts: nonlinear.actionCounts
    });
  }
  const mean = key => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  const summary = {
    seeds: rows.length,
    trainingObservations: budget,
    nonlinearMae: mean("nonlinearMae"),
    randomMae: mean("randomMae"),
    linearMae: mean("linearMae"),
    mechanismF1: mean("mechanismF1"),
    shiftWarmMae: mean("shiftWarmMae"),
    shiftColdMae: mean("shiftColdMae"),
    nonlinearWinsVsRandom: rows.filter(r => r.nonlinearMae < r.randomMae).length,
    nonlinearImprovementVsLinear: 1 - mean("nonlinearMae") / mean("linearMae"),
    warmStartWins: rows.filter(r => r.shiftWarmMae < r.shiftColdMae).length
  };
  const acceptance = {
    nonlinearBeatsLinearBy20Percent: summary.nonlinearImprovementVsLinear >= 0.20,
    mechanismF1AtLeast075: summary.mechanismF1 >= 0.75,
    informationGainBeatsRandom: summary.nonlinearMae < summary.randomMae,
    warmStartBeatsColdStart: summary.shiftWarmMae < summary.shiftColdMae
  };
  return { summary, acceptance, perSeed: rows };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runBenchmark(Number(process.env.SEEDS || 20), Number(process.env.BUDGET || 500));
  process.stdout.write(JSON.stringify(result, null, 2));
}
