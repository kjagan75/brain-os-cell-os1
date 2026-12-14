import { readFileSync } from "node:fs";

export const RESOURCES = ["compute", "memory", "communication", "coordination", "maintenance"];
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const normalise = xs => { const s = xs.reduce((a, b) => a + b, 0); return s ? xs.map(x => x / s) : xs.map(() => 1 / xs.length); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (1664525 * s + 1013904223) >>> 0) / 4294967296); }
function shuffle(xs, random) { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function entropy(xs) { const total = xs.reduce((a, b) => a + b, 0); if (!total) return 0; return -xs.reduce((h, x) => { if (!x) return h; const p = x / total; return h + p * Math.log(p); }, 0) / Math.log(xs.length); }

export function demandAt(epoch, phaseLength = 120) {
  const phase = Math.floor(epoch / phaseLength) % 3;
  return [
    [0.36, 0.25, 0.17, 0.13, 0.09],
    [0.10, 0.36, 0.25, 0.17, 0.12],
    [0.12, 0.10, 0.36, 0.25, 0.17]
  ][phase];
}
function validate(options) {
  const cfg = { population: 100, epochs: 360, phaseLength: 120, seed: 8028, neighbours: 4,
    sensorsPerCell: 2, learningRate: 0.16, exploration: 0.035, observationNoise: 0.02,
    negotiationWeight: 0.72, commitmentWeight: 0.38, capabilityWeight: 0.12,
    temperature: 7, ...options };
  if (!Number.isInteger(cfg.population) || cfg.population < 10) throw new Error("population must be an integer >= 10");
  if (!Number.isInteger(cfg.phaseLength) || cfg.phaseLength < 10) throw new Error("phaseLength must be an integer >= 10");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < cfg.phaseLength * 3) throw new Error("epochs must cover at least three demand phases");
  if (!Number.isInteger(cfg.neighbours) || cfg.neighbours < 1 || cfg.neighbours >= cfg.population / 2) throw new Error("neighbours must be between 1 and population/2");
  if (!Number.isInteger(cfg.sensorsPerCell) || cfg.sensorsPerCell < 1 || cfg.sensorsPerCell > 5) throw new Error("sensorsPerCell must be between 1 and 5");
  if (!["independent", "broadcast", "negotiation", "negotiation_no_commitment"].includes(cfg.mode ?? "negotiation")) throw new Error("invalid mode");
  return cfg;
}
function makeCells(cfg, random) {
  return Array.from({ length: cfg.population }, (_, id) => {
    const sensors = shuffle([0, 1, 2, 3, 4], random).slice(0, cfg.sensorsPerCell);
    const capability = Array.from({ length: 5 }, (_, a) => sensors.includes(a) ? 0.75 + random() * 0.25 : 0.35 + random() * 0.25);
    return { id, sensors, capability, estimate: Array(5).fill(0.2), q: Array(5).fill(0.2),
      lastAction: Math.floor(random() * 5), actionCounts: Array(5).fill(0),
      phaseCounts: Array.from({ length: 3 }, () => Array(5).fill(0)), receivedMessages: 0 };
  });
}
function neighboursOf(index, cfg) {
  const ids = new Set();
  for (let d = 1; d <= cfg.neighbours; d++) {
    ids.add((index - d + cfg.population) % cfg.population);
    ids.add((index + d) % cfg.population);
  }
  return [...ids];
}
function runOne(cfg) {
  const random = rng(cfg.seed + 401), noise = rng(cfg.seed + 503), policy = rng(cfg.seed + 607);
  const cells = makeCells(cfg, random), history = [], phaseScores = [[], [], []], phaseDemandErrors = [[], [], []];
  const mode = cfg.mode ?? "negotiation";
  const shares = mode !== "independent";
  const negotiates = mode === "negotiation" || mode === "negotiation_no_commitment";
  const usesCommitments = mode !== "negotiation_no_commitment";
  let messageCount = 0;
  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    const phase = Math.floor(epoch / cfg.phaseLength) % 3;
    const demand = demandAt(epoch, cfg.phaseLength);
    const observations = cells.map(cell => {
      const row = Array(5).fill(null);
      for (const a of cell.sensors) row[a] = clamp(demand[a] + (noise() - 0.5) * cfg.observationNoise);
      return row;
    });
    const advertisements = cells.map(cell => ({
      action: cell.lastAction,
      capacity: cell.capability[cell.lastAction],
      offer: [...cell.capability],
      sensed: observations[cells.indexOf(cell)]
    }));
    const peerData = cells.map((cell, i) => {
      const supply = Array(5).fill(0), demandSignals = Array.from({ length: 5 }, () => []);
      if (shares) for (const j of neighboursOf(i, cfg)) {
        const ad = advertisements[j];
        if (usesCommitments) supply[ad.action] += ad.capacity;
        else if (negotiates) for (let a = 0; a < 5; a++) supply[a] += ad.offer[a];
        for (let a = 0; a < 5; a++) if (ad.sensed[a] !== null) demandSignals[a].push(ad.sensed[a]);
        messageCount++;
      }
      return { supply, demandSignals };
    });
    const chosen = [];
    for (let i = 0; i < cfg.population; i++) {
      const cell = cells[i], peers = peerData[i];
      for (let a = 0; a < 5; a++) {
        if (observations[i][a] !== null) cell.estimate[a] = 0.68 * observations[i][a] + 0.32 * cell.estimate[a];
        else if (peers.demandSignals[a].length) {
          const peerEstimate = mean(peers.demandSignals[a]);
          cell.estimate[a] = 0.62 * peerEstimate + 0.38 * cell.estimate[a];
        }
      }
      const localSupply = normalise(peers.supply.map(x => x + 0.001));
      const utilities = cell.estimate.map((estimatedDemand, a) => {
        const scarcity = negotiates ? 1 - localSupply[a] : 0;
        const commitment = negotiates ? cfg.commitmentWeight * (1 - localSupply[a]) : 0;
        const capability = cfg.capabilityWeight * cell.capability[a];
        const learned = 0.18 * cell.q[a];
        return Math.max(0.001, estimatedDemand + cfg.negotiationWeight * scarcity * estimatedDemand + commitment * estimatedDemand + capability + learned);
      });
      let action;
      if (policy() < cfg.exploration) action = Math.floor(policy() * 5);
      else {
        const weights = normalise(utilities.map(x => Math.exp(Math.min(20, x * cfg.temperature))));
        let draw = policy(), selected = 4;
        for (let a = 0; a < 5; a++) { draw -= weights[a]; if (draw <= 0) { selected = a; break; } }
        action = selected;
      }
      chosen.push(action);
    }
    const allocation = Array(5).fill(0);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i], action = chosen[i], observed = observations[i][action];
      const localReward = observed === null ? cell.estimate[action] : observed;
      cell.q[action] += cfg.learningRate * (localReward - cell.q[action]);
      cell.lastAction = action;
      cell.actionCounts[action]++;
      cell.phaseCounts[phase][action]++;
      allocation[action]++;
    }
    const rates = normalise(allocation);
    const score = clamp(1 - 0.5 * rates.reduce((sum, x, a) => sum + Math.abs(x - demand[a]), 0));
    const error = 0.5 * rates.reduce((sum, x, a) => sum + Math.abs(x - demand[a]), 0);
    history.push(score); phaseScores[phase].push(score); phaseDemandErrors[phase].push(error);
  }
  const phaseRoles = cells[0].phaseCounts.map((_, p) => {
    const counts = Array(5).fill(0);
    for (const cell of cells) {
      const row = cell.phaseCounts[p], role = row.indexOf(Math.max(...row));
      counts[role]++;
    }
    return counts;
  });
  const actionDistribution = Array(5).fill(0);
  for (const cell of cells) for (let a = 0; a < 5; a++) actionDistribution[a] += cell.actionCounts[a];
  const cellEntropy = cells.map(cell => {
    const total = cell.actionCounts.reduce((a, b) => a + b, 0);
    return entropy(cell.actionCounts.map(x => total ? x / total : 0));
  });
  const dominantRoles = Array(5).fill(0);
  for (const cell of cells) dominantRoles[cell.actionCounts.indexOf(Math.max(...cell.actionCounts))]++;
  const roleDiversity = entropy(dominantRoles);
  const roleChanges = mean(cells.map(cell => {
    const roles = cell.phaseCounts.map(row => row.indexOf(Math.max(...row)));
    return (Number(roles[0] !== roles[1]) + Number(roles[1] !== roles[2])) / 2;
  }));
  const supplyBalance = entropy(actionDistribution);
  return {
    experiment: "E002.8", mode, seed: cfg.seed, population: cfg.population, epochs: cfg.epochs,
    meanScore: mean(history), finalScore: mean(history.slice(-20)), phaseScores: phaseScores.map(mean),
    phaseDemandError: phaseDemandErrors.map(mean), phaseRoles, actionDistribution,
    withinCellSpecialization: 1 - mean(cellEntropy), populationRoleDiversity: roleDiversity,
    specializationQuality: (1 - mean(cellEntropy)) * roleDiversity, phaseRoleChangeRate: roleChanges,
    supplyBalance, messageCount, meanMessagesPerCellEpoch: messageCount / (cfg.population * cfg.epochs)
  };
}
export function runExperiment(options = {}) { return runOne(validate(options)); }
export function runSuite(options = {}) {
  return ["independent", "broadcast", "negotiation", "negotiation_no_commitment"].map(mode => runExperiment({ ...options, mode }));
}
export function runBenchmark({ seeds = Array.from({ length: 25 }, (_, i) => 8028 + i), ...options } = {}) {
  const modes = ["independent", "broadcast", "negotiation", "negotiation_no_commitment"];
  return { experiment: "E002.8 decentralized capacity negotiation benchmark", seeds,
    conditions: modes.map(mode => {
      const runs = seeds.map(seed => runExperiment({ ...options, seed, mode }));
      const avg = key => mean(runs.map(r => r[key]));
      return { mode, runs: runs.length, meanScore: avg("meanScore"), finalScore: avg("finalScore"),
        withinCellSpecialization: avg("withinCellSpecialization"), populationRoleDiversity: avg("populationRoleDiversity"),
        specializationQuality: avg("specializationQuality"), phaseRoleChangeRate: avg("phaseRoleChangeRate"),
        supplyBalance: avg("supplyBalance"), meanMessagesPerCellEpoch: avg("meanMessagesPerCellEpoch"),
        phaseScores: [0, 1, 2].map(p => mean(runs.map(r => r.phaseScores[p]))) };
    }) };
}
if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  let config = {};
  try { config = JSON.parse(readFileSync(new URL("../config/default.json", import.meta.url), "utf8")); } catch {}
  const singleSeed = runSuite(config);
  console.log(JSON.stringify({ singleSeed, benchmark: runBenchmark({ ...config, seeds: Array.from({ length: 25 }, (_, i) => 8028 + i) }) }, null, 2));
}
