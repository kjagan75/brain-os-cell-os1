import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const DEFAULTS = {
  population: 100, epochs: 240, seed: 20261206, neighbours: 6,
  learningRate: 0.18, temperature: 0.075, exploration: 0.025,
  communicationInfluence: 0.015, hebbianRate: 0.006,
  energyCost: 0.003, energyRecovery: 0.006, evolution: false
};
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const genomeHash = createHash("sha256").update("E002.2-identical-cell-genome-market-feedback-v1").digest("hex");

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function pick(xs, random) { return xs[Math.floor(random() * xs.length)]; }
function demandAt(epoch) {
  if (epoch < 80) return { context: 0, demand: [0.55, 0.15, 0.10, 0.10, 0.10] };
  if (epoch < 160) return { context: 1, demand: [0.10, 0.55, 0.10, 0.15, 0.10] };
  return { context: 2, demand: [0.10, 0.10, 0.50, 0.20, 0.10] };
}
function makeNetwork(n, degree, random) {
  return Array.from({ length: n }, (_, source) => {
    const pool = Array.from({ length: n }, (_, i) => i).filter(i => i !== source);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, Math.min(degree, n - 1)).map(target => ({ target, weight: 0.2 }));
  });
}
function softmax(values, temperature) {
  const max = Math.max(...values);
  const exps = values.map(value => Math.exp((value - max) / Math.max(0.01, temperature)));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map(value => value / total);
}
function samplePolicy(cell, context, message, cfg, random) {
  if (random() < cfg.exploration) return Math.floor(random() * ACTIONS.length);
  const values = cell.q[context].map((q, action) =>
    q + (cfg.communication ? cfg.communicationInfluence * message[action] : 0)
  );
  const probabilities = softmax(values, cfg.temperature);
  let draw = random();
  for (let action = 0; action < probabilities.length; action++) {
    draw -= probabilities[action];
    if (draw <= 0) return action;
  }
  return probabilities.length - 1;
}

export function runExperiment(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  if (!Number.isInteger(cfg.population) || cfg.population < 2) throw new Error("population must be an integer >= 2");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < 1) throw new Error("epochs must be an integer >= 1");
  if (cfg.evolution) throw new Error("Genetic evolution is disabled in E002.2");
  const random = rng(cfg.seed);
  const cells = Array.from({ length: cfg.population }, (_, id) => ({
    id, genomeHash,
    q: Array.from({ length: 3 }, () => Array(ACTIONS.length).fill(0.5)),
    countsByContext: Array.from({ length: 3 }, () => Array(ACTIONS.length).fill(0)),
    totalCounts: Array(ACTIONS.length).fill(0),
    lastAction: -1, lastReward: 0, energy: 1, rewardTotal: 0
  }));
  const network = makeNetwork(cfg.population, cfg.neighbours, random);
  const initialWeights = network.flat().map(edge => edge.weight);
  const scores = [], phaseScores = [[], [], []], phaseActions = [[], [], []];
  const phaseErrors = [[], [], []], phaseEpochs = [0, 0, 0];
  const epochRecords = [];

  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    const { context, demand } = demandAt(epoch);
    const messages = Array.from({ length: cfg.population }, () => Array(ACTIONS.length).fill(0));
    if (cfg.communication) {
      for (let source = 0; source < cells.length; source++) {
        const sender = cells[source];
        if (sender.lastAction < 0) continue;
        for (const edge of network[source]) {
          messages[edge.target][sender.lastAction] += edge.weight * sender.lastReward;
        }
      }
      for (const row of messages) {
        const total = row.reduce((a, b) => a + b, 0) || 1;
        for (let a = 0; a < row.length; a++) row[a] /= total;
      }
    }

    const actions = cells.map(cell => cfg.learning
      ? samplePolicy(cell, context, messages[cell.id], cfg, random)
      : Math.floor(random() * ACTIONS.length));
    const counts = Array(ACTIONS.length).fill(0);
    for (const action of actions) counts[action]++;
    const allocation = counts.map(count => count / cfg.population);
    const error = mean(allocation.map((share, action) => Math.abs(share - demand[action])));
    const score = clamp(1 - 2.5 * error);
    scores.push(score);
    phaseScores[context].push(score);
    phaseErrors[context].push(error);
    phaseEpochs[context]++;
    epochRecords.push({ epoch, context, score, error, allocation });

    // Population-level market feedback: scarce actions receive a positive value signal;
    // over-supplied actions receive a negative signal. Every cell observes the same public
    // scarcity signal, but retains its own Q-table and stochastic policy.
    const actionSignals = demand.map((targetShare, action) =>
      clamp(0.5 + 2.4 * (targetShare - allocation[action]))
    );
    for (const cell of cells) {
      const action = actions[cell.id];
      const reward = actionSignals[action];
      cell.rewardTotal += reward;
      cell.countsByContext[context][action]++;
      cell.totalCounts[action]++;
      if (cfg.learning) {
        const old = cell.q[context][action];
        cell.q[context][action] = old + cfg.learningRate * (reward - old);
      }
      cell.energy = clamp(cell.energy - cfg.energyCost + cfg.energyRecovery * reward, 0, 1.2);
      cell.lastAction = action;
      cell.lastReward = reward;
    }

    if (cfg.learning && cfg.communication) {
      for (let source = 0; source < cells.length; source++) {
        for (const edge of network[source]) {
          const sameAction = actions[source] === actions[edge.target];
          const pairReward = (cells[source].lastReward + cells[edge.target].lastReward) / 2;
          const delta = sameAction ? cfg.hebbianRate * (pairReward - 0.5) : -cfg.hebbianRate * 0.2;
          edge.weight = clamp(edge.weight + delta, 0.01, 1);
        }
      }
    }
    for (let action = 0; action < ACTIONS.length; action++) {
      phaseActions[context].push(allocation[action]);
    }
  }

  const totalActions = cfg.population * cfg.epochs;
  const actionDistribution = ACTIONS.map((_, action) =>
    cells.reduce((sum, cell) => sum + cell.totalCounts[action], 0) / totalActions
  );
  const profiles = new Set(cells.map(cell =>
    cell.countsByContext.map(counts => counts.indexOf(Math.max(...counts))).join("-")
  ));
  const weights = network.flat().map(edge => edge.weight);
  const contextResults = phaseScores.map((values, context) => {
    const records = epochRecords.filter(record => record.context === context);
    const averageAllocation = ACTIONS.map((_, action) => mean(records.map(record => record.allocation[action])));
    return {
      context, epochs: phaseEpochs[context],
      meanAllocationScore: mean(values),
      meanAbsoluteDemandError: mean(phaseErrors[context]),
      targetDemand: demandAt(context * 80).demand,
      averageAllocation,
      final20AllocationScore: mean(values.slice(-20))
    };
  });
  const windowSize = Math.min(20, cfg.epochs);
  const firstWindowScore = mean(scores.slice(0, windowSize));
  const lastWindowScore = mean(scores.slice(-windowSize));
  return {
    experiment: "E002.2", seed: cfg.seed, population: cfg.population, epochs: cfg.epochs,
    genomeCount: new Set(cells.map(cell => cell.genomeHash)).size, genomeHash,
    learning: cfg.learning, communication: cfg.communication, evolution: false,
    meanAllocationScore: mean(scores),
    meanAbsoluteDemandError: mean(epochRecords.map(record => record.error)),
    firstWindowScore, lastWindowScore, adaptationGain: lastWindowScore - firstWindowScore,
    meanReward: mean(cells.map(cell => cell.rewardTotal / cfg.epochs)),
    meanEnergy: Math.min(1.2, mean(cells.map(cell => cell.energy))),
    survivalRate: cells.filter(cell => cell.energy > 0.05).length / cfg.population,
    actionDistribution, distinctCellProfiles: profiles.size,
    meanHebbianWeightChange: mean(weights.map((weight, i) => Math.abs(weight - initialWeights[i]))),
    contextResults
  };
}

export function runSuite(options = {}) {
  return [
    runExperiment({ ...options, learning: false, communication: false }),
    runExperiment({ ...options, learning: true, communication: false }),
    runExperiment({ ...options, learning: true, communication: true })
  ];
}

export function runBenchmark({ seeds = Array.from({ length: 25 }, (_, i) => 2001 + i), ...options } = {}) {
  const names = ["random-control", "market-learning", "market-learning-communication"];
  const conditions = names.map((condition, index) => {
    const runs = seeds.map(seed => runSuite({ ...options, seed })[index]);
    const scores = runs.map(run => run.meanAllocationScore);
    const scoreMean = mean(scores);
    return {
      condition, runs: runs.length,
      meanAllocationScore: scoreMean,
      standardDeviation: Math.sqrt(mean(scores.map(score => (score - scoreMean) ** 2))),
      meanAbsoluteDemandError: mean(runs.map(run => run.meanAbsoluteDemandError)),
      meanAdaptationGain: mean(runs.map(run => run.adaptationGain)),
      meanSurvivalRate: mean(runs.map(run => run.survivalRate)),
      meanDistinctCellProfiles: mean(runs.map(run => run.distinctCellProfiles))
    };
  });
  return { experiment: "E002.2 benchmark", seeds, conditions };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let config = {};
  try { config = JSON.parse(readFileSync(new URL("../config/default.json", import.meta.url), "utf8")); } catch {}
  console.log(JSON.stringify({
    singleSeed: runSuite(config),
    multiSeed: runBenchmark({ ...config, seeds: Array.from({ length: 25 }, (_, i) => 2001 + i) })
  }, null, 2));
}
