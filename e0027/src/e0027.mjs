import { readFileSync } from "node:fs";

export const ACTIONS = ["compute", "memory", "communication", "coordination", "maintenance"];
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const normalise = xs => { const s = xs.reduce((a, b) => a + b, 0); return s ? xs.map(x => x / s) : xs.map(() => 1 / xs.length); };
function rng(seed) { let s = seed >>> 0; return () => ((s = (1664525 * s + 1013904223) >>> 0) / 4294967296); }
function shuffle(xs, random) { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function entropy(xs) { const total = xs.reduce((a, b) => a + b, 0); if (!total) return 0; return -xs.reduce((h, x) => { if (!x) return h; const p = x / total; return h + p * Math.log(p); }, 0) / Math.log(xs.length); }
export function demandAt(epoch, phaseLength = 120) {
  const phase = Math.floor(epoch / phaseLength) % 3;
  const profiles = [[0.34, 0.26, 0.18, 0.13, 0.09], [0.10, 0.34, 0.26, 0.18, 0.12], [0.12, 0.10, 0.34, 0.26, 0.18]];
  return profiles[phase];
}
function optionsOf(options) {
  const cfg = { population: 100, epochs: 360, phaseLength: 120, seed: 7027, neighbours: 4, sensorsPerCell: 2,
    learningRate: 0.18, exploration: 0.025, observationNoise: 0.025, crowdingPenalty: 0.24, roleInertia: 0.12,
    softmaxTemperature: 2.4, ...options };
  if (!Number.isInteger(cfg.population) || cfg.population < 10) throw new Error("population must be an integer >= 10");
  if (!Number.isInteger(cfg.epochs) || cfg.epochs < cfg.phaseLength * 3) throw new Error("epochs must cover at least three demand phases");
  if (!Number.isInteger(cfg.phaseLength) || cfg.phaseLength < 10) throw new Error("phaseLength must be an integer >= 10");
  if (!Number.isInteger(cfg.neighbours) || cfg.neighbours < 1 || cfg.neighbours >= cfg.population / 2) throw new Error("neighbours must be between 1 and population/2");
  if (!["independent", "sharing", "niche", "niche_no_inertia"].includes(cfg.mode ?? "niche")) throw new Error("invalid mode");
  return cfg;
}
function makeCells(cfg, random) {
  return Array.from({ length: cfg.population }, (_, id) => ({
    id, sensors: shuffle([0, 1, 2, 3, 4], random).slice(0, cfg.sensorsPerCell),
    estimates: Array(5).fill(0.2), q: Array(5).fill(0.2), role: Math.floor(random() * 5),
    phaseCounts: Array.from({ length: 3 }, () => Array(5).fill(0)), actionCounts: Array(5).fill(0)
  }));
}
function runOne(cfg) {
  const random = rng(cfg.seed + 101), noise = rng(cfg.seed + 211), policy = rng(cfg.seed + 307);
  const cells = makeCells(cfg, random), history = [], phaseScores = [[], [], []], phaseRoles = [];
  const mode = cfg.mode ?? "niche";
  const shares = mode !== "independent", niches = mode === "niche" || mode === "niche_no_inertia";
  const inertia = mode !== "niche_no_inertia";
  for (let epoch = 0; epoch < cfg.epochs; epoch++) {
    const demand = demandAt(epoch, cfg.phaseLength), phase = Math.floor(epoch / cfg.phaseLength) % 3;
    const obs = cells.map(c => {
      const row = Array(5).fill(null);
      for (const a of c.sensors) row[a] = clamp(demand[a] + (noise() - 0.5) * cfg.observationNoise);
      return row;
    });
    const peerSignals = cells.map((c, i) => {
      const sums = Array(5).fill(0), counts = Array(5).fill(0);
      if (shares) for (let offset = 1; offset <= cfg.neighbours; offset++) {
        for (const j of [(i - offset + cfg.population) % cfg.population, (i + offset) % cfg.population]) {
          for (let a = 0; a < 5; a++) if (obs[j][a] !== null) { sums[a] += obs[j][a]; counts[a]++; }
        }
      }
      return sums.map((x, a) => counts[a] ? x / counts[a] : null);
    });
    const previousRoles = cells.map(c => c.role), actions = [];
    const localCounts = cells.map((c, i) => {
      const counts = Array(5).fill(0);
      for (let offset = 1; offset <= cfg.neighbours; offset++) {
        counts[previousRoles[(i - offset + cfg.population) % cfg.population]]++;
        counts[previousRoles[(i + offset) % cfg.population]]++;
      }
      return counts;
    });
    for (let i = 0; i < cfg.population; i++) {
      const c = cells[i];
      for (let a = 0; a < 5; a++) {
        if (obs[i][a] !== null) c.estimates[a] = 0.72 * obs[i][a] + 0.28 * c.estimates[a];
        else if (peerSignals[i][a] !== null) c.estimates[a] = 0.58 * peerSignals[i][a] + 0.42 * c.estimates[a];
      }
      const utilities = c.estimates.map((estimate, a) => {
        const crowd = niches ? cfg.crowdingPenalty * localCounts[i][a] / (2 * cfg.neighbours) : 0;
        const stick = inertia && c.role === a ? cfg.roleInertia : 0;
        return Math.max(0.001, estimate + 0.22 * c.q[a] - crowd + stick);
      });
      let action;
      if (policy() < cfg.exploration) action = Math.floor(policy() * 5);
      else {
        const weights = normalise(utilities.map(x => Math.exp(Math.min(20, x * cfg.softmaxTemperature))));
        let draw = policy(), selected = 4;
        for (let a = 0; a < 5; a++) { draw -= weights[a]; if (draw <= 0) { selected = a; break; } }
        action = selected;
      }
      c.role = action; c.actionCounts[action]++; c.phaseCounts[phase][action]++; actions.push(action);
      const signal = obs[i][action] !== null ? obs[i][action] : c.estimates[action];
      const crowdPenalty = niches ? cfg.crowdingPenalty * localCounts[i][action] / (2 * cfg.neighbours) : 0;
      const reward = clamp(signal - crowdPenalty);
      c.q[action] += cfg.learningRate * (reward - c.q[action]);
    }
    const allocation = Array(5).fill(0);
    for (const a of actions) allocation[a]++;
    const rates = normalise(allocation);
    const score = clamp(1 - 0.5 * rates.reduce((sum, x, a) => sum + Math.abs(x - demand[a]), 0));
    history.push(score); phaseScores[phase].push(score);
  }
  for (let p = 0; p < 3; p++) {
    const roles = Array(5).fill(0);
    for (const c of cells) {
      const counts = c.phaseCounts[p], role = counts.indexOf(Math.max(...counts));
      roles[role]++;
    }
    phaseRoles.push(roles);
  }
  const cellEntropy = cells.map(c => entropy(c.actionCounts));
  const dominantRoles = Array(5).fill(0);
  for (const c of cells) dominantRoles[c.actionCounts.indexOf(Math.max(...c.actionCounts))]++;
  const roleDiversity = entropy(dominantRoles);
  const phaseReassignment = mean(cells.map(c => {
    const roles = c.phaseCounts.map(counts => counts.indexOf(Math.max(...counts)));
    return (Number(roles[0] !== roles[1]) + Number(roles[1] !== roles[2])) / 2;
  }));
  const neighbourAgreement = mean(cells.map((c, i) => {
    let same = 0;
    for (let offset = 1; offset <= cfg.neighbours; offset++) {
      same += Number(c.role === cells[(i + offset) % cfg.population].role);
    }
    return same / cfg.neighbours;
  }));
  const specialization = 1 - mean(cellEntropy);
  return {
    experiment: "E002.7", mode, seed: cfg.seed, population: cfg.population, epochs: cfg.epochs,
    meanScore: mean(history), finalScore: mean(history.slice(-20)),
    phaseScores: phaseScores.map(mean), phaseRoles, dominantRoleCounts: dominantRoles,
    withinCellSpecialization: specialization, populationRoleDiversity: roleDiversity,
    specializationQuality: specialization * roleDiversity, phaseReassignmentRate: phaseReassignment,
    neighbourRoleAgreement: neighbourAgreement, cellEntropy: mean(cellEntropy), scores: history
  };
}
export function runExperiment(options = {}) { return runOne(optionsOf(options)); }
export function runSuite(options = {}) {
  return ["independent", "sharing", "niche", "niche_no_inertia"].map(mode => runExperiment({ ...options, mode }));
}
export function runBenchmark({ seeds = Array.from({ length: 25 }, (_, i) => 7027 + i), ...options } = {}) {
  const modes = ["independent", "sharing", "niche", "niche_no_inertia"];
  return { experiment: "E002.7 self-organisation benchmark", seeds, conditions: modes.map(mode => {
    const runs = seeds.map(seed => runExperiment({ ...options, seed, mode }));
    const avg = key => mean(runs.map(r => r[key]));
    return { mode, runs: runs.length, meanScore: avg("meanScore"), finalScore: avg("finalScore"),
      withinCellSpecialization: avg("withinCellSpecialization"), populationRoleDiversity: avg("populationRoleDiversity"),
      specializationQuality: avg("specializationQuality"), phaseReassignmentRate: avg("phaseReassignmentRate"),
      neighbourRoleAgreement: avg("neighbourRoleAgreement"),
      phaseScores: [0, 1, 2].map(p => mean(runs.map(r => r.phaseScores[p]))) };
  }) };
}
if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  let config = {};
  try { config = JSON.parse(readFileSync(new URL("../config/default.json", import.meta.url), "utf8")); } catch {}
  const singleSeed = runSuite(config).map(({ scores, ...r }) => r);
  console.log(JSON.stringify({ singleSeed, benchmark: runBenchmark({ ...config, seeds: Array.from({ length: 25 }, (_, i) => 7027 + i) }) }, null, 2));
}
