import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const DEFAULTS = {
  population: 100, epochs: 240, seed: 20261205, neighbours: 6,
  learningRate: 0.16, exploration: 0.12, communicationInfluence: 0.06,
  hebbianRate: 0.012, energyCost: 0.004, energyRecovery: 0.009,
  evolution: false
};
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const argmax = xs => xs.reduce((best, value, index) => value > xs[best] ? index : best, 0);
const genomeHash = createHash("sha256").update("E002.1-identical-cell-genome-contextual-learning-v1").digest("hex");

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function pickRandom(xs, random) { return xs[Math.floor(random() * xs.length)]; }
function demandAt(epoch) {
  if (epoch < 80) return { context: 0, demand: [0.55, 0.15, 0.10, 0.10, 0.10] };
  if (epoch < 160) return { context: 1, demand: [0.10, 0.55, 0.10, 0.15, 0.10] };
  return { context: 2, demand: [0.10, 0.10, 0.50, 0.20, 0.10] };
}
function makeNetwork(n, degree, random) {
  return Array.from({ length: n }, (_, source) => {
    const candidates = Array.from({ length: n }, (_, i) => i).filter(i => i !== source);
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    return candidates.slice(0, Math.min(degree, n - 1)).map(target => ({ target, weight: 0.2 }));
  });
}
function chooseAction(cell, context, messages, cfg, random) {
  if (random() < cfg.exploration) return Math.floor(random() * ACTIONS.length);
  const values = cell.q[context].map((q, action) =>
    q + (cfg.communication ? Math.min(cfg.communicationInfluence, messages[action] * cfg.communicationInfluence) : 0)
  );
  const best = Math.max(...values);
  // Random tie-breaking prevents action zero winning merely because all initial Q-values are equal.
  return pickRandom(values.map((v, i) => ({ v, i })).filter(x => Math.abs(x.v - best) < 1e-12).map(x => x.i), random);
}

export function runExperiment(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  if (!Number.isInteger(cfg.population) || cfg.population < 2) throw new Error("population must be an integer >= 2");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < 1) throw new Error("epochs must be an integer >= 1");
  if (cfg.evolution) throw new Error("Genetic evolution is disabled in E002.1");
  const random = rng(cfg.seed);
  const cells = Array.from({ length: cfg.population }, (_, id) => ({
    id, genomeHash, q: Array.from({ length: 3 }, () => Array(ACTIONS.length).fill(0)),
    countsByContext: Array.from({ length: 3 }, () => Array(ACTIONS.length).fill(0)),
    totalCounts: Array(ACTIONS.length).fill(0), lastAction: -1,
    lastReward: 0, energy: 1, rewardTotal: 0
  }));
  const network = makeNetwork(cfg.population, cfg.neighbours, random);
  const initialWeights = network.flat().map(edge => edge.weight);
  const scores = [], phaseScores = [[], [], []], phaseActions = [[], [], []];
  const phaseEpochs = [0, 0, 0];

  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    const { context, demand } = demandAt(epoch);
    const messages = Array.from({ length: cfg.population }, () => Array(ACTIONS.length).fill(0));
    if (cfg.communication) {
      for (let source = 0; source < cells.length; source++) {
        const sender = cells[source];
        if (sender.lastAction < 0) continue;
        for (const edge of network[source]) {
          // A neighbour's signal is weighted by its recent reward, not just its previous action.
          messages[edge.target][sender.lastAction] += edge.weight * sender.lastReward;
        }
      }
      for (const row of messages) {
        const total = row.reduce((a, b) => a + b, 0) || 1;
        for (let a = 0; a < row.length; a++) row[a] /= total;
      }
    }

    const actions = cells.map(cell => cfg.learning
      ? chooseAction(cell, context, messages[cell.id], { ...cfg, communication: cfg.communication }, random)
      : Math.floor(random() * ACTIONS.length));
    const counts = Array(ACTIONS.length).fill(0);
    for (const action of actions) counts[action]++;
    const allocation = counts.map(x => x / cfg.population);
    const score = clamp(1 - allocation.reduce((sum, share, a) => sum + Math.abs(share - demand[a]), 0) / 2);
    scores.push(score); phaseScores[context].push(score); phaseEpochs[context]++;

    for (const cell of cells) {
      const action = actions[cell.id];
      const underSupply = demand[action] - allocation[action];
      // Reward combines marginal usefulness, shared outcome, and a modest energy-efficiency term.
      const reward = clamp(0.50 + 0.65 * underSupply + 0.20 * (score - 0.5) + 0.10 * (cell.energy - 0.5));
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

    // Reward-modulated Hebbian plasticity: useful co-activity strengthens; poor co-activity decays.
    if (cfg.learning && cfg.communication) {
      for (let source = 0; source < cells.length; source++) {
        for (const edge of network[source]) {
          const sameAction = actions[source] === actions[edge.target];
          const pairReward = (cells[source].lastReward + cells[edge.target].lastReward) / 2;
          const delta = sameAction ? cfg.hebbianRate * (pairReward - 0.5) : -cfg.hebbianRate * 0.25;
          edge.weight = clamp(edge.weight + delta, 0.01, 1);
        }
      }
    }
    for (let a = 0; a < ACTIONS.length; a++) phaseActions[context].push(counts[a] / cfg.population);
  }

  const totalActions = cells.reduce((sum, cell) => sum + cell.totalCounts.reduce((a, b) => a + b, 0), 0);
  const actionDistribution = ACTIONS.map((_, action) =>
    cells.reduce((sum, cell) => sum + cell.totalCounts[action], 0) / Math.max(1, totalActions)
  );
  // A cell profile is its preferred action in each of the three environmental contexts.
  // This is a behavioural signature, not a pre-assigned cell role.
  const activeProfiles = new Set(cells.map(cell =>
    cell.countsByContext.map(counts => argmax(counts)).join("-")
  ));
  const weights = network.flat().map(edge => edge.weight);
  const contextResults = phaseScores.map((values, context) => ({
    context, epochs: phaseEpochs[context], meanAllocationScore: mean(values),
    actionDistribution: ACTIONS.map((_, action) => {
      const samples = [];
      for (let i = 0; i < phaseActions[context].length; i += ACTIONS.length) samples.push(phaseActions[context][i + action]);
      return mean(samples);
    })
  }));
  return {
    experiment: "E002.1", seed: cfg.seed, population: cfg.population, epochs: cfg.epochs,
    genomeCount: new Set(cells.map(cell => cell.genomeHash)).size, genomeHash,
    learning: cfg.learning, communication: cfg.communication, evolution: false,
    meanAllocationScore: mean(scores),
    earlyAllocationScore: mean(scores.slice(0, Math.max(1, Math.floor(scores.length / 3)))),
    lateAllocationScore: mean(scores.slice(-Math.max(1, Math.floor(scores.length / 3)))),
    meanReward: mean(cells.map(cell => cell.rewardTotal / cfg.epochs)),
    meanEnergy: Math.min(1.2, mean(cells.map(cell => cell.energy))),
    survivalRate: cells.filter(cell => cell.energy > 0.05).length / cfg.population,
    actionDistribution, distinctCellProfiles: activeProfiles.size,
    meanHebbianWeightChange: mean(weights.map((w, i) => Math.abs(w - initialWeights[i]))),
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

export function runBenchmark({ seeds = Array.from({ length: 25 }, (_, i) => 1001 + i), ...options } = {}) {
  const conditions = ["random-control", "context-learning", "context-learning-communication"];
  const results = conditions.map((condition, index) => {
    const runs = seeds.map(seed => runSuite({ ...options, seed })[index]);
    return {
      condition, runs: runs.length,
      meanAllocationScore: mean(runs.map(run => run.meanAllocationScore)),
      standardDeviation: Math.sqrt(mean(runs.map(run => (run.meanAllocationScore - mean(runs.map(x => x.meanAllocationScore))) ** 2))),
      meanSurvivalRate: mean(runs.map(run => run.survivalRate)),
      meanDistinctCellProfiles: mean(runs.map(run => run.distinctCellProfiles))
    };
  });
  return { experiment: "E002.1 benchmark", seeds, conditions: results };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let config = {};
  try { config = JSON.parse(readFileSync(new URL("../config/default.json", import.meta.url), "utf8")); } catch {}
  console.log(JSON.stringify({ singleSeed: runSuite(config), multiSeed: runBenchmark({ ...config, seeds: Array.from({ length: 25 }, (_, i) => 1001 + i) }) }, null, 2));
}
