import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const GENOME_HASH = createHash("sha256").update("CELL-OS-E002.4-identical-genome-v1").digest("hex");
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function shuffle(xs, random) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function normalise(xs) {
  const sum = xs.reduce((a, b) => a + b, 0);
  return sum ? xs.map(x => x / sum) : xs.map(() => 1 / xs.length);
}
export function demandAt(epoch, random) {
  // A new demand vector is sampled at irregularly spaced decision windows.
  const phase = Math.floor(epoch / 40);
  const weights = Array.from({ length: ACTIONS.length }, () => 0.08 + random() * 0.84);
  const demand = normalise(weights);
  return { phase, demand };
}
function createPopulation(cfg, random) {
  return Array.from({ length: cfg.population }, (_, id) => ({
    id, genomeHash: GENOME_HASH,
    sensors: shuffle(ACTIONS.map((_, i) => i), random).slice(0, cfg.sensorsPerCell),
    q: Array(ACTIONS.length).fill(0.5),
    memory: [], actionCounts: Array(ACTIONS.length).fill(0),
    energy: 0.75 + random() * 0.25, active: true, cooldown: 0,
    lastAction: -1, lastReward: 0, totalReward: 0, failures: 0, recoveries: 0
  }));
}
function createNetwork(cells, degree, random) {
  return cells.map((cell, i) => shuffle(cells.map((_, j) => j).filter(j => j !== i), random)
    .slice(0, Math.min(degree, cells.length - 1))
    .map(target => ({ target, trust: 0.5, messages: 0 })));
}
function observe(cell, demand, random) {
  const out = Array(ACTIONS.length).fill(null);
  for (const a of cell.sensors) out[a] = clamp(demand[a] + (random() - 0.5) * 0.12);
  return out;
}
function estimate(cell, action, observation) {
  if (observation[action] !== null) return observation[action];
  const seen = cell.memory.filter(x => x.action === action).slice(-8);
  return seen.length ? mean(seen.map(x => x.reward)) : 0.25;
}
function peerSignals(cell, row, cells, mode) {
  const votes = Array(ACTIONS.length).fill(0);
  let total = 0;
  for (const edge of row) {
    const peer = cells[edge.target];
    if (!peer.active || peer.lastAction < 0) continue;
    const weight = mode === "adaptive" ? edge.trust : 1;
    const signal = weight * (0.2 + 0.8 * peer.lastReward);
    votes[peer.lastAction] += signal;
    total += signal;
  }
  return total ? votes.map(x => x / total) : votes;
}
function choose(cell, observation, messages, mode, cfg, random) {
  if (mode === "random") return Math.floor(random() * ACTIONS.length);
  if (random() < cfg.exploration) return Math.floor(random() * ACTIONS.length);
  const values = ACTIONS.map((_, a) =>
    0.68 * estimate(cell, a, observation) + 0.32 * cell.q[a] +
    (mode === "none" ? 0 : cfg.messageInfluence * messages[a]));
  const max = Math.max(...values);
  const probs = values.map(v => Math.exp((v - max) / 0.12));
  const sum = probs.reduce((a, b) => a + b, 0);
  let draw = random();
  for (let a = 0; a < probs.length; a++) {
    draw -= probs[a] / sum;
    if (draw <= 0) return a;
  }
  return probs.length - 1;
}
function retain(cell, item, capacity) {
  cell.memory.push(item);
  if (cell.memory.length > capacity) cell.memory.shift();
}
export function runExperiment(options = {}) {
  const cfg = {
    population: 100, epochs: 400, seed: 20261208, neighbours: 6,
    sensorsPerCell: 2, memoryCapacity: 32, failureThreshold: 0.08,
    recoveryEnergy: 0.42, recoveryDelay: 8, energyCost: 0.012,
    energyRecovery: 0.009, learningRate: 0.18, exploration: 0.035,
    messageInfluence: 0.16, ...options
  };
  if (!Number.isInteger(cfg.population) || cfg.population < 5) throw new Error("population must be an integer >= 5");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < 40) throw new Error("epochs must be an integer >= 40");
  if (!Number.isInteger(cfg.sensorsPerCell) || cfg.sensorsPerCell < 1 || cfg.sensorsPerCell > ACTIONS.length) throw new Error("sensorsPerCell must be between 1 and 5");
  const mode = cfg.mode ?? "adaptive";
  if (!["random", "none", "fixed", "adaptive"].includes(mode)) throw new Error("mode must be random, none, fixed or adaptive");
  const random = rng(cfg.seed);
  const cells = createPopulation(cfg, random);
  const network = createNetwork(cells, cfg.neighbours, random);
  let demand = [0.2, 0.2, 0.2, 0.2, 0.2], windowRemaining = 0;
  const scores = [], energyHistory = [], activeHistory = [], windows = [];
  let previousWindowScore = null, shockRecovery = null, firstPostShockScore = null;
  let lastShockEpoch = -1, recoveryEpochs = [];
  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    if (windowRemaining <= 0) {
      const next = demandAt(epoch, random);
      demand = next.demand;
      windowRemaining = 24 + Math.floor(random() * 33);
      windows.push({ epoch, phase: next.phase, demand: [...demand] });
      if (previousWindowScore !== null && shockRecovery === null) {
        lastShockEpoch = epoch;
        firstPostShockScore = null;
      }
    }
    windowRemaining--;
    const active = cells.filter(c => c.active);
    const observations = cells.map(c => c.active ? observe(c, demand, random) : null);
    const actions = cells.map((cell, i) => {
      if (!cell.active) return -1;
      const msgs = mode === "none" || mode === "random" ? Array(ACTIONS.length).fill(0) : peerSignals(cell, network[i], cells, mode);
      return choose(cell, observations[i], msgs, mode, cfg, random);
    });
    const counts = Array(ACTIONS.length).fill(0);
    for (const a of actions) if (a >= 0) counts[a]++;
    const allocation = normalise(counts.map(x => x + 0.0001));
    const error = mean(allocation.map((x, a) => Math.abs(x - demand[a])));
    const score = clamp(1 - 2.5 * error);
    scores.push(score);
    if (lastShockEpoch === epoch && firstPostShockScore === null) firstPostShockScore = score;
    if (firstPostShockScore !== null && score >= 0.90 && recoveryEpochs.length === 0) {
      recoveryEpochs.push(epoch - lastShockEpoch);
    }
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.active) {
        cell.cooldown--;
        if (cell.cooldown <= 0) {
          cell.active = true;
          cell.energy = cfg.recoveryEnergy;
          cell.recoveries++;
          cell.lastAction = -1;
        }
        continue;
      }
      const action = actions[i], obs = observations[i];
      const fit = estimate(cell, action, obs);
      const maintenanceBonus = action === 4 ? 0.13 : 0;
      const reward = clamp(0.78 * fit + maintenanceBonus + (cell.energy > 0.35 ? 0.08 : -0.10));
      if (mode !== "random") cell.q[action] += cfg.learningRate * (reward - cell.q[action]);
      cell.actionCounts[action]++;
      cell.totalReward += reward;
      cell.energy = clamp(cell.energy - cfg.energyCost * (action === 4 ? 0.35 : 1) + cfg.energyRecovery * (action === 4 ? 1.8 : reward), 0, 1);
      retain(cell, { epoch, action, reward }, cfg.memoryCapacity);
      cell.lastAction = action;
      cell.lastReward = reward;
      if (cell.energy <= cfg.failureThreshold) {
        cell.active = false;
        cell.cooldown = cfg.recoveryDelay;
        cell.failures++;
      }
    }
    if (mode === "adaptive") {
      for (let i = 0; i < network.length; i++) {
        for (const edge of network[i]) {
          const peer = cells[edge.target];
          if (peer.lastAction < 0) continue;
          edge.trust = clamp(edge.trust + 0.035 * (peer.lastReward - edge.trust), 0.05, 0.95);
          edge.messages++;
        }
      }
    }
    energyHistory.push(mean(cells.map(c => c.energy)));
    activeHistory.push(active.length / cfg.population);
    previousWindowScore = score;
  }
  const actionDistribution = ACTIONS.map((_, a) => cells.reduce((n, c) => n + c.actionCounts[a], 0) /
    Math.max(1, cells.reduce((n, c) => n + c.actionCounts.reduce((x, y) => x + y, 0), 0)));
  const dominantRoles = cells.map(c => c.actionCounts.indexOf(Math.max(...c.actionCounts)));
  const roleCounts = ACTIONS.map((name, a) => ({ role: name, cells: dominantRoles.filter(x => x === a).length }));
  const edges = network.flat();
  return {
    experiment: "E002.4", mode, seed: cfg.seed, population: cfg.population, epochs: cfg.epochs,
    genomeCount: new Set(cells.map(c => c.genomeHash)).size,
    meanAllocationScore: mean(scores),
    firstWindowScore: mean(scores.slice(0, 30)),
    lastWindowScore: mean(scores.slice(-30)),
    meanAbsoluteDemandError: mean(scores.map(x => (1 - x) / 2.5)),
    meanEnergy: mean(energyHistory),
    minimumActiveRate: Math.min(...activeHistory),
    finalActiveRate: activeHistory.at(-1),
    survivalRate: cells.filter(c => c.active || c.recoveries > 0).length / cfg.population,
    failureEvents: cells.reduce((n, c) => n + c.failures, 0),
    recoveryEvents: cells.reduce((n, c) => n + c.recoveries, 0),
    meanRecoveryEpochs: recoveryEpochs.length ? mean(recoveryEpochs) : null,
    distinctDominantRoles: new Set(dominantRoles).size,
    roleCounts, actionDistribution,
    meanMemoryEntries: mean(cells.map(c => c.memory.length)),
    meanConnectionTrust: mean(edges.map(e => e.trust)),
    demandWindows: windows.length
  };
}
export function runSuite(options = {}) {
  return ["random", "none", "fixed", "adaptive"].map(mode => runExperiment({ ...options, mode }));
}
export function runBenchmark({ seeds = Array.from({ length: 25 }, (_, i) => 4001 + i), ...options } = {}) {
  const names = ["random", "none", "fixed", "adaptive"];
  return {
    experiment: "E002.4 benchmark", seeds,
    conditions: names.map(mode => {
      const runs = seeds.map(seed => runExperiment({ ...options, seed, mode }));
      const values = runs.map(r => r.meanAllocationScore);
      const avg = mean(values);
      return {
        mode, runs: runs.length, meanAllocationScore: avg,
        standardDeviation: Math.sqrt(mean(values.map(x => (x - avg) ** 2))),
        meanAbsoluteDemandError: mean(runs.map(r => r.meanAbsoluteDemandError)),
        meanEnergy: mean(runs.map(r => r.meanEnergy)),
        meanMinimumActiveRate: mean(runs.map(r => r.minimumActiveRate)),
        meanFailureEvents: mean(runs.map(r => r.failureEvents)),
        meanRecoveryEvents: mean(runs.map(r => r.recoveryEvents)),
        meanDistinctDominantRoles: mean(runs.map(r => r.distinctDominantRoles))
      };
    })
  };
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let config = {};
  try { config = JSON.parse(readFileSync(new URL("../config/default.json", import.meta.url), "utf8")); } catch {}
  console.log(JSON.stringify({
    singleSeed: runSuite(config),
    multiSeed: runBenchmark({ ...config, seeds: Array.from({ length: 25 }, (_, i) => 4001 + i) })
  }, null, 2));
}
