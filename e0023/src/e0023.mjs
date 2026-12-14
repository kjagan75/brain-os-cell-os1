import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const DEFAULTS = {
  population: 100, epochs: 300, seed: 20261207, neighbours: 6, learning: true,
  sensorsPerCell: 2, observationNoise: 0.08, memoryCapacity: 24,
  learningRate: 0.16, temperature: 0.11, exploration: 0.04,
  messageInfluence: 0.10, trustRate: 0.025, energyCost: 0.0025,
  energyRecovery: 0.004, evolution: false
};
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const genomeHash = createHash("sha256").update("CELL-OS-E002.3-identical-genome-v1").digest("hex");

function rng(seed) {
  let state = seed >>> 0;
  return () => ((state = (1664525 * state + 1013904223) >>> 0) / 4294967296);
}
function shuffle(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function demandAt(epoch) {
  if (epoch < 100) return { phase: 0, demand: [0.55, 0.15, 0.10, 0.10, 0.10] };
  if (epoch < 200) return { phase: 1, demand: [0.10, 0.55, 0.10, 0.15, 0.10] };
  return { phase: 2, demand: [0.10, 0.10, 0.50, 0.20, 0.10] };
}
function makeCells(cfg, random) {
  return Array.from({ length: cfg.population }, (_, id) => ({
    id, genomeHash,
    // Sensor identity is acquired at initialisation; genomes remain identical.
    sensors: shuffle(ACTIONS.map((_, i) => i), random).slice(0, cfg.sensorsPerCell).sort((a, b) => a - b),
    q: Array.from({ length: ACTIONS.length }, () => Array(ACTIONS.length).fill(0.5)),
    memory: [],
    actionCounts: Array(ACTIONS.length).fill(0),
    phaseActionCounts: Array.from({ length: 3 }, () => Array(ACTIONS.length).fill(0)),
    lastAction: -1, lastReward: 0, energy: 1,
    rewardTotal: 0, observations: 0
  }));
}
function makeNetwork(cells, degree, random) {
  return cells.map((cell, i) =>
    shuffle(cells.map((_, j) => j).filter(j => j !== i), random)
      .slice(0, Math.min(degree, cells.length - 1))
      .map(target => ({ target, trust: 0.5, messages: 0 }))
  );
}
function observe(cell, demand, cfg, random) {
  const values = Array(ACTIONS.length).fill(null);
  for (const action of cell.sensors) {
    values[action] = clamp(demand[action] + (random() - 0.5) * cfg.observationNoise);
  }
  return values;
}
function inferContext(observation) {
  let best = -1, value = -Infinity;
  for (let i = 0; i < observation.length; i++) {
    if (observation[i] !== null && observation[i] > value) {
      best = i; value = observation[i];
    }
  }
  return best;
}
function localValue(cell, action, observation) {
  const sensed = observation[action];
  if (sensed !== null) return sensed;
  const related = cell.memory.filter(item => item.action === action);
  return related.length ? mean(related.slice(-8).map(item => item.reward)) : 0.35;
}
function messagesFor(cell, networkRow, cells, cfg) {
  const votes = Array(ACTIONS.length).fill(0);
  let total = 0;
  for (const edge of networkRow) {
    const peer = cells[edge.target];
    if (peer.lastAction < 0 || peer.memory.length === 0) continue;
    const signal = edge.trust * (0.25 + 0.75 * peer.lastReward);
    votes[peer.lastAction] += signal;
    total += signal;
  }
  return total ? votes.map(v => v / total) : votes;
}
function softmax(values, temperature) {
  const max = Math.max(...values);
  const exps = values.map(v => Math.exp((v - max) / Math.max(0.02, temperature)));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map(v => v / sum);
}
function selectAction(cell, context, observation, messages, cfg, random) {
  if (!cfg.learning) return Math.floor(random() * ACTIONS.length);
  if (random() < cfg.exploration) return Math.floor(random() * ACTIONS.length);
  const values = ACTIONS.map((_, action) =>
    0.58 * localValue(cell, action, observation) +
    0.32 * cell.q[context][action] +
    (cfg.communication ? cfg.messageInfluence * messages[action] : 0)
  );
  const probabilities = softmax(values, cfg.temperature);
  let draw = random();
  for (let action = 0; action < probabilities.length; action++) {
    draw -= probabilities[action];
    if (draw <= 0) return action;
  }
  return probabilities.length - 1;
}
function localReward(cell, action, observation) {
  const demandFit = localValue(cell, action, observation);
  const energyBonus = cell.energy > 0.35 ? 0.08 : -0.08;
  const repeatPenalty = cell.memory.slice(-4).filter(x => x.action === action).length >= 4 ? 0.04 : 0;
  return clamp(0.82 * demandFit + energyBonus - repeatPenalty);
}
function remember(cell, entry, capacity) {
  cell.memory.push(entry);
  if (cell.memory.length > capacity) cell.memory.shift();
}
function updateTrust(network, cells) {
  for (let source = 0; source < cells.length; source++) {
    for (const edge of network[source]) {
      const peer = cells[edge.target];
      if (peer.lastAction < 0) continue;
      const evidence = peer.lastReward;
      edge.trust = clamp(edge.trust + 0.025 * (evidence - edge.trust), 0.05, 0.95);
      edge.messages++;
    }
  }
}

export function runExperiment(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  if (!Number.isInteger(cfg.population) || cfg.population < 2) throw new Error("population must be an integer >= 2");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < 1) throw new Error("epochs must be an integer >= 1");
  if (!Number.isInteger(cfg.sensorsPerCell) || cfg.sensorsPerCell < 1 || cfg.sensorsPerCell > ACTIONS.length) throw new Error("sensorsPerCell must be between 1 and 5");
  if (cfg.evolution) throw new Error("Genetic evolution is disabled in E002.3");
  const random = rng(cfg.seed);
  const cells = makeCells(cfg, random);
  const network = makeNetwork(cells, cfg.neighbours, random);
  const scores = [], phaseRecords = [[], [], []], epochRecords = [];
  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    const { phase, demand } = demandAt(epoch);
    const observations = cells.map(cell => observe(cell, demand, cfg, random));
    const actions = cells.map((cell, i) => {
      const context = inferContext(observations[i]);
      const messages = cfg.communication ? messagesFor(cell, network[i], cells, cfg) : Array(ACTIONS.length).fill(0);
      return selectAction(cell, context, observations[i], messages, cfg, random);
    });
    const counts = Array(ACTIONS.length).fill(0);
    for (const action of actions) counts[action]++;
    const allocation = counts.map(n => n / cfg.population);
    const error = mean(allocation.map((share, action) => Math.abs(share - demand[action])));
    const score = clamp(1 - 2.5 * error);
    scores.push(score);
    phaseRecords[phase].push({ score, error, allocation });
    epochRecords.push({ epoch, phase, score, error });
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i], action = actions[i], context = inferContext(observations[i]);
      const reward = localReward(cell, action, observations[i]);
      if (cfg.learning) cell.q[context][action] += cfg.learningRate * (reward - cell.q[context][action]);
      cell.actionCounts[action]++;
      cell.phaseActionCounts[phase][action]++;
      cell.rewardTotal += reward;
      cell.observations++;
      cell.energy = clamp(cell.energy - cfg.energyCost + cfg.energyRecovery * reward, 0, 1.2);
      remember(cell, { epoch, phase, action, reward, context, sensed: cell.sensors.map(s => [s, observations[i][s]]) }, cfg.memoryCapacity);
      cell.lastAction = action;
      cell.lastReward = reward;
    }
    if (cfg.communication) updateTrust(network, cells);
  }
  const total = cfg.population * cfg.epochs;
  const actionDistribution = ACTIONS.map((_, action) => cells.reduce((sum, c) => sum + c.actionCounts[action], 0) / total);
  const profiles = new Set(cells.map(c => c.phaseActionCounts.map(row => row.indexOf(Math.max(...row))).join("-")));
  const phaseResults = phaseRecords.map((records, phase) => {
    const target = demandAt(phase * 100).demand;
    return {
      phase, epochs: records.length, targetDemand: target,
      meanAllocationScore: mean(records.map(x => x.score)),
      meanAbsoluteDemandError: mean(records.map(x => x.error)),
      averageAllocation: ACTIONS.map((_, a) => mean(records.map(x => x.allocation[a])))
    };
  });
  const trustValues = network.flat().map(edge => edge.trust);
  return {
    experiment: "E002.3", seed: cfg.seed, population: cfg.population, epochs: cfg.epochs,
    genomeCount: new Set(cells.map(c => c.genomeHash)).size, genomeHash,
    learning: cfg.learning, communication: cfg.communication, evolution: false,
    meanAllocationScore: mean(scores),
    meanAbsoluteDemandError: mean(epochRecords.map(x => x.error)),
    firstWindowScore: mean(scores.slice(0, Math.min(20, scores.length))),
    lastWindowScore: mean(scores.slice(-Math.min(20, scores.length))),
    meanReward: mean(cells.map(c => c.rewardTotal / c.observations)),
    meanEnergy: mean(cells.map(c => c.energy)),
    survivalRate: cells.filter(c => c.energy > 0.05).length / cfg.population,
    actionDistribution, distinctCellProfiles: profiles.size,
    meanMemoryEntries: mean(cells.map(c => c.memory.length)),
    meanSensorCount: mean(cells.map(c => c.sensors.length)),
    sensorCoverage: ACTIONS.map((name, action) => ({ action: name, cells: cells.filter(c => c.sensors.includes(action)).length })),
    meanConnectionTrust: mean(trustValues),
    phaseResults
  };
}
export function runSuite(options = {}) {
  return [
    runExperiment({ ...options, learning: false, communication: false }),
    runExperiment({ ...options, communication: false }),
    runExperiment({ ...options, communication: true })
  ];
}
export function runBenchmark({ seeds = Array.from({ length: 25 }, (_, i) => 3001 + i), ...options } = {}) {
  const names = ["random-control", "local-learning", "local-learning-communication"];
  const conditions = names.map((condition, index) => {
    const runs = seeds.map(seed => runSuite({ ...options, seed })[index]);
    const values = runs.map(x => x.meanAllocationScore), avg = mean(values);
    return {
      condition, runs: runs.length, meanAllocationScore: avg,
      standardDeviation: Math.sqrt(mean(values.map(x => (x - avg) ** 2))),
      meanAbsoluteDemandError: mean(runs.map(x => x.meanAbsoluteDemandError)),
      meanDistinctCellProfiles: mean(runs.map(x => x.distinctCellProfiles)),
      meanEnergy: mean(runs.map(x => x.meanEnergy)),
      meanSurvivalRate: mean(runs.map(x => x.survivalRate))
    };
  });
  return { experiment: "E002.3 benchmark", seeds, conditions };
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  let config = {};
  try { config = JSON.parse(readFileSync(new URL("../config/default.json", import.meta.url), "utf8")); } catch {}
  console.log(JSON.stringify({
    singleSeed: runSuite(config),
    multiSeed: runBenchmark({ ...config, seeds: Array.from({ length: 25 }, (_, i) => 3001 + i) })
  }, null, 2));
}
