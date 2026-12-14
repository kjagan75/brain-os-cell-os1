import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const GENOME_HASH = createHash("sha256").update("CELL-OS-E002.4-identical-genome-v2").digest("hex");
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

// Demand has a persistent component: each new window shifts the previous
// workload toward a newly sampled dominant resource instead of white noise.
export function demandAt(epoch, random, previousDemand = Array(ACTIONS.length).fill(1 / ACTIONS.length), persistence = 0.72) {
  const dominant = Math.floor(random() * ACTIONS.length);
  const target = Array.from({ length: ACTIONS.length }, (_, a) => 0.025 + random() * 0.10 + (a === dominant ? 0.72 : 0));
  const next = normalise(target.map((x, a) => persistence * previousDemand[a] + (1 - persistence) * x));
  return { phase: Math.floor(epoch / 40), demand: next };
}
function createPopulation(cfg, random) {
  return Array.from({ length: cfg.population }, (_, id) => ({
    id, genomeHash: GENOME_HASH,
    sensors: shuffle(ACTIONS.map((_, i) => i), random).slice(0, cfg.sensorsPerCell),
    q: Array(ACTIONS.length).fill(1 / ACTIONS.length),
    memory: [], actionCounts: Array(ACTIONS.length).fill(0),
    energy: 0.75 + random() * 0.25, active: true, cooldown: 0,
    lastAction: -1, lastReward: 0, lastObservation: Array(ACTIONS.length).fill(null),
    totalReward: 0, failures: 0, recoveries: 0
  }));
}
function createNetwork(cells, degree, random) {
  return cells.map((cell, i) => shuffle(cells.map((_, j) => j).filter(j => j !== i), random)
    .slice(0, Math.min(degree, cells.length - 1))
    .map(target => ({ target, trust: 0.7, messages: 0, agreements: 0, comparisons: 0 })));
}
function observe(cell, demand, random, noise) {
  const out = Array(ACTIONS.length).fill(null);
  for (const a of cell.sensors) out[a] = clamp(demand[a] + (random() - 0.5) * noise);
  return out;
}
function peerEstimates(row, cells, mode) {
  const weighted = Array(ACTIONS.length).fill(0);
  const weights = Array(ACTIONS.length).fill(0);
  for (const edge of row) {
    const peer = cells[edge.target];
    if (!peer.active) continue;
    const weight = mode === "adaptive" ? edge.trust : 1;
    for (let a = 0; a < ACTIONS.length; a++) {
      const value = peer.lastObservation[a];
      if (value === null) continue;
      weighted[a] += value * weight;
      weights[a] += weight;
    }
  }
  return weighted.map((sum, a) => weights[a] ? sum / weights[a] : null);
}
function buildEstimates(cell, ownObservation, peers, mode, cfg) {
  return ACTIONS.map((_, a) => {
    if (ownObservation[a] !== null) return 0.75 * ownObservation[a] + 0.25 * cell.q[a];
    if (mode !== "none" && mode !== "random" && peers[a] !== null) return 0.7 * peers[a] + 0.3 * cell.q[a];
    const remembered = cell.memory.filter(x => x.action === a).slice(-cfg.memoryLookback);
    return remembered.length ? mean(remembered.map(x => x.demand)) : 1 / ACTIONS.length;
  });
}
function choose(estimates, mode, cfg, random) {
  if (mode === "random") return Math.floor(random() * ACTIONS.length);
  // A soft allocation policy uses the sensed demand profile directly. A small
  // floor avoids starving low-demand functions and supports role diversity.
  if (random() < cfg.exploration) return Math.floor(random() * ACTIONS.length);
  const weights = estimates.map(x => cfg.probabilityFloor + Math.pow(Math.max(0.001, x), cfg.policyExponent));
  const probs = normalise(weights);
  let draw = random();
  for (let a = 0; a < probs.length; a++) {
    draw -= probs[a];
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
    sensorsPerCell: 2, memoryCapacity: 32, memoryLookback: 8,
    failureThreshold: 0.08, recoveryEnergy: 0.42, recoveryDelay: 8,
    energyCost: 0.004, energyRecovery: 0.005, learningRate: 0.28,
    exploration: 0.025, messageInfluence: 1, observationNoise: 0.025,
    demandPersistence: 0.72, policyExponent: 1.7, probabilityFloor: 0.015,
    ...options
  };
  if (!Number.isInteger(cfg.population) || cfg.population < 5) throw new Error("population must be an integer >= 5");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < 40) throw new Error("epochs must be an integer >= 40");
  if (!Number.isInteger(cfg.sensorsPerCell) || cfg.sensorsPerCell < 1 || cfg.sensorsPerCell > ACTIONS.length) throw new Error("sensorsPerCell must be between 1 and 5");
  const mode = cfg.mode ?? "adaptive";
  if (!["random", "none", "fixed", "adaptive"].includes(mode)) throw new Error("mode must be random, none, fixed or adaptive");
  const random = rng(cfg.seed);
  const cells = createPopulation(cfg, random);
  const network = createNetwork(cells, cfg.neighbours, random);
  let demand = Array(ACTIONS.length).fill(1 / ACTIONS.length);
  let windowRemaining = 0;
  const scores = [], energyHistory = [], activeHistory = [], windows = [];
  let previousWindowScore = null, lastShockEpoch = -1, recoveryEpochs = [];
  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    if (windowRemaining <= 0) {
      const next = demandAt(epoch, random, demand, cfg.demandPersistence);
      demand = next.demand;
      windowRemaining = 24 + Math.floor(random() * 33);
      windows.push({ epoch, phase: next.phase, demand: [...demand] });
      if (previousWindowScore !== null) lastShockEpoch = epoch;
    }
    windowRemaining--;
    const active = cells.filter(c => c.active);
    const observations = cells.map(c => c.active ? observe(c, demand, random, cfg.observationNoise) : null);
    // Every cell broadcasts its partial observation from the previous epoch.
    const peerData = cells.map((cell, i) => cell.active && mode !== "none" && mode !== "random"
      ? peerEstimates(network[i], cells, mode) : Array(ACTIONS.length).fill(null));
    const estimates = cells.map((cell, i) => cell.active
      ? buildEstimates(cell, observations[i], peerData[i], mode, cfg) : null);
    const actions = cells.map((cell, i) => cell.active
      ? choose(estimates[i], mode, cfg, random) : -1);
    const counts = Array(ACTIONS.length).fill(0);
    for (const a of actions) if (a >= 0) counts[a]++;
    const allocation = normalise(counts.map(x => x + 0.0001));
    const error = mean(allocation.map((x, a) => Math.abs(x - demand[a])));
    const score = clamp(1 - 2.5 * error);
    scores.push(score);
    if (lastShockEpoch === epoch && score >= 0.90) recoveryEpochs.push(0);
    else if (lastShockEpoch >= 0 && recoveryEpochs.length === 0 && epoch > lastShockEpoch && score >= 0.90) recoveryEpochs.push(epoch - lastShockEpoch);

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (!cell.active) {
        cell.cooldown--;
        if (cell.cooldown <= 0) {
          cell.active = true;
          cell.energy = cfg.recoveryEnergy;
          cell.recoveries++;
          cell.lastAction = -1;
          cell.lastObservation = Array(ACTIONS.length).fill(null);
        }
        continue;
      }
      const action = actions[i], obs = observations[i];
      for (const a of cell.sensors) {
        // Q values learn demand estimates, not the action's own reward. This
        // keeps the policy contextual and responsive to changing workloads.
        cell.q[a] += cfg.learningRate * (obs[a] - cell.q[a]);
      }
      const reward = clamp(estimates[i][action]);
      cell.actionCounts[action]++;
      cell.totalReward += reward;
      cell.energy = clamp(cell.energy - cfg.energyCost + cfg.energyRecovery * (0.5 + 0.5 * reward), 0, 1);
      retain(cell, { epoch, action, demand: reward }, cfg.memoryCapacity);
      cell.lastAction = action;
      cell.lastReward = reward;
      cell.lastObservation = [...obs];
      if (cell.energy <= cfg.failureThreshold) {
        cell.active = false;
        cell.cooldown = cfg.recoveryDelay;
        cell.failures++;
      }
    }
    if (mode === "adaptive") {
      for (let i = 0; i < network.length; i++) {
        if (!cells[i].active || observations[i] === null) continue;
        for (const edge of network[i]) {
          const peer = cells[edge.target];
          if (!peer.active) continue;
          for (const a of cells[i].sensors) {
            if (observations[i][a] === null || peer.lastObservation[a] === null) continue;
            const difference = Math.abs(peer.lastObservation[a] - observations[i][a]);
            edge.trust = clamp(edge.trust + 0.04 * ((1 - difference / 0.25) - edge.trust), 0.05, 0.98);
            edge.comparisons++;
          }
          edge.messages++;
        }
      }
    } else if (mode === "fixed") {
      for (const row of network) for (const edge of row) edge.messages++;
    }
    energyHistory.push(mean(cells.map(c => c.energy)));
    activeHistory.push(active.length / cfg.population);
    previousWindowScore = score;
  }
  const actionTotal = cells.reduce((n, c) => n + c.actionCounts.reduce((x, y) => x + y, 0), 0);
  const actionDistribution = ACTIONS.map((_, a) => cells.reduce((n, c) => n + c.actionCounts[a], 0) / Math.max(1, actionTotal));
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
    survivalRate: cells.filter(c => c.active).length / cfg.population,
    failureEvents: cells.reduce((n, c) => n + c.failures, 0),
    recoveryEvents: cells.reduce((n, c) => n + c.recoveries, 0),
    meanRecoveryEpochs: recoveryEpochs.length ? mean(recoveryEpochs) : null,
    distinctDominantRoles: new Set(dominantRoles).size,
    roleCounts, actionDistribution,
    meanMemoryEntries: mean(cells.map(c => c.memory.length)),
    meanConnectionTrust: mean(edges.map(e => e.trust)),
    meanMessagesPerEdge: mean(edges.map(e => e.messages)),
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
        meanDistinctDominantRoles: mean(runs.map(r => r.distinctDominantRoles)),
        meanConnectionTrust: mean(runs.map(r => r.meanConnectionTrust))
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
