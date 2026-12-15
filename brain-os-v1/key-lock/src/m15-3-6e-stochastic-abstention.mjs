import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TRAIN_SEEDS = Array.from({ length: 80 }, (_, i) => 31001 + i);
const VALIDATION_SEEDS = Array.from({ length: 60 }, (_, i) => 32001 + i);
const CONFIRMATION_SEEDS = Array.from({ length: 100 }, (_, i) => 33001 + i);
const OUTCOMES = ['expected', 'degraded', 'hazard'];
const ALPHA = 0.5;
const MIN_SUPPORT = 12;
const MIN_WILSON_LOWER = 0.62;
const RISK_LAMBDA = 0.35;
const FLOOR = 1e-12;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}
function sample(probabilities, random) {
  const x = random(); let cumulative = 0;
  for (const [outcome, probability] of Object.entries(probabilities)) {
    cumulative += probability;
    if (x <= cumulative) return outcome;
  }
  return Object.keys(probabilities).at(-1);
}
function key(context) { return [context.layoutClass, context.mechanism, context.tile, context.hasKey ? 1 : 0, context.action].join('|'); }
function contexts() {
  const result = [];
  for (const mechanism of ['standard', 'conveyor']) {
    for (const tile of ['.', '>', 'D']) {
      for (const action of ['forward', 'side']) {
        result.push({ layoutClass: 'known-layout-family', mechanism, tile, hasKey: tile !== 'D', action });
      }
    }
  }
  return result;
}
function truth(context, regime) {
  const conveyor = context.mechanism === 'conveyor' || context.tile === '>';
  const side = context.action === 'side';
  if (regime === 'shifted-dynamics') {
    return side
      ? { expected: 0.55, degraded: 0.30, hazard: 0.15 }
      : { expected: conveyor ? 0.48 : 0.66, degraded: 0.32, hazard: conveyor ? 0.20 : 0.02 };
  }
  if (regime === 'unseen-layout') {
    return { expected: side ? 0.42 : 0.58, degraded: 0.27, hazard: side ? 0.31 : 0.15 };
  }
  return side
    ? { expected: 0.62, degraded: 0.28, hazard: 0.10 }
    : { expected: conveyor ? 0.68 : 0.86, degraded: conveyor ? 0.24 : 0.12, hazard: conveyor ? 0.08 : 0.02 };
}
function collect(seeds, regime, sourceContexts) {
  const rows = [];
  for (const seed of seeds) {
    const random = rng(seed ^ (regime === 'shifted-dynamics' ? 0x9e3779b9 : regime === 'unseen-layout' ? 0x85ebca6b : 0xc2b2ae35));
    for (const context of sourceContexts) {
      const probabilities = truth(context, regime);
      for (let repeat = 0; repeat < 8; repeat++) {
        rows.push({ seed, context: key(context), contextObject: context, scenario: [context.layoutClass, context.mechanism, context.tile, context.hasKey ? 1 : 0].join('|'), repeat, outcome: sample(probabilities, random), probabilities, regime });
      }
    }
  }
  return rows;
}
function fit(rows) {
  const counts = new Map();
  for (const row of rows) {
    if (!counts.has(row.context)) counts.set(row.context, Object.fromEntries(OUTCOMES.map(o => [o, 0])));
    counts.get(row.context)[row.outcome]++;
  }
  return counts;
}
function predict(counts, context, method) {
  const observed = counts.get(context);
  if (!observed) return { probabilities: null, support: 0, abstain: true, lower: 0 };
  const support = OUTCOMES.reduce((sum, o) => sum + observed[o], 0);
  const smoothing = method === 'frequency' ? 0 : ALPHA;
  const denominator = support + smoothing * OUTCOMES.length;
  const probabilities = Object.fromEntries(OUTCOMES.map(o => [o, (observed[o] + smoothing) / denominator]));
  const winner = OUTCOMES.reduce((best, o) => probabilities[o] > probabilities[best] ? o : best, OUTCOMES[0]);
  // One-sided Wilson lower bound for top-category frequency; conservative screening only.
  const z = 1.6448536269514722, p = observed[winner] / support, z2 = z * z;
  const lower = (p + z2 / (2 * support) - z * Math.sqrt((p * (1 - p) + z2 / (4 * support)) / support)) / (1 + z2 / support);
  return { probabilities, support, winner, lower, abstain: method === 'guarded' && (support < MIN_SUPPORT || lower < MIN_WILSON_LOWER) };
}
function scores(rows, counts, method) {
  let brier = 0, logLoss = 0, correct = 0, predicted = 0, abstained = 0, ece = 0;
  const bins = Array.from({ length: 10 }, () => ({ n: 0, confidence: 0, correct: 0 }));
  for (const row of rows) {
    const pred = predict(counts, row.context, method);
    if (pred.abstain || !pred.probabilities) { abstained++; continue; }
    predicted++;
    const winner = OUTCOMES.reduce((best, o) => pred.probabilities[o] > pred.probabilities[best] ? o : best, OUTCOMES[0]);
    const hit = winner === row.outcome;
    if (hit) correct++;
    for (const outcome of OUTCOMES) brier += (pred.probabilities[outcome] - (row.outcome === outcome ? 1 : 0)) ** 2;
    logLoss += -Math.log(Math.max(FLOOR, pred.probabilities[row.outcome]));
    const confidence = pred.probabilities[winner], bin = bins[Math.min(9, Math.floor(confidence * 10))];
    bin.n++; bin.confidence += confidence; bin.correct += hit ? 1 : 0;
  }
  for (const bin of bins) if (bin.n) ece += bin.n / predicted * Math.abs(bin.confidence / bin.n - bin.correct / bin.n);
  return { observations: rows.length, predicted, abstained, coverage: rows.length ? predicted / rows.length : 0,
    conditionalAccuracy: predicted ? correct / predicted : null, multiclassBrier: predicted ? brier / predicted : null,
    logLoss: predicted ? logLoss / predicted : null, topLabelECE: predicted ? ece : null };
}
function evaluateDecisions(rows, counts, policy) {
  const grouped = new Map();
  for (const row of rows) {
    const decisionKey = row.seed + '|' + row.scenario + '|' + row.repeat;
    if (!grouped.has(decisionKey)) grouped.set(decisionKey, []);
    grouped.get(decisionKey).push(row);
  }
  let reward = 0, safeFallbacks = 0, decisions = 0, unsafe = 0;
  for (const choices of grouped.values()) {
    const ranked = choices.map(row => {
      const pred = predict(counts, row.context, policy === 'frequency' ? 'frequency' : 'guarded');
      if (!pred.probabilities || (policy === 'guarded' && (pred.support < MIN_SUPPORT || pred.lower < MIN_WILSON_LOWER))) return { row, value: -Infinity, abstain: true };
      const utilities = { expected: 1, degraded: 0.2, hazard: -2 };
      const mean = OUTCOMES.reduce((sum, o) => sum + pred.probabilities[o] * utilities[o], 0);
      const variance = OUTCOMES.reduce((sum, o) => sum + pred.probabilities[o] * (utilities[o] - mean) ** 2, 0);
      const value = policy === 'guarded' ? mean - RISK_LAMBDA * Math.sqrt(variance) : mean;
      return { row, value, abstain: false };
    }).sort((a, b) => b.value - a.value);
    const chosen = ranked[0].abstain ? null : ranked[0].row;
    if (!chosen) { safeFallbacks++; reward += 0.2; decisions++; continue; }
    const actualUtility = { expected: 1, degraded: 0.2, hazard: -2 }[chosen.outcome];
    reward += actualUtility; decisions++; if (chosen.outcome === 'hazard') unsafe++;
  }
  return { decisions, meanUtility: reward / decisions, safeFallbacks, hazardOutcomes: unsafe };
}
function assertPartitions() {
  const sets = [TRAIN_SEEDS, VALIDATION_SEEDS, CONFIRMATION_SEEDS];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
    if (sets[i].some(seed => sets[j].includes(seed))) throw new Error('M15.3.6E seed partitions overlap');
  }
}
export function runM1536E({ outputPath = resolve('artifacts/m15-3-6e-stochastic-abstention-report.json') } = {}) {
  assertPartitions();
  const known = contexts();
  const train = collect(TRAIN_SEEDS, 'in-domain', known);
  const validation = collect(VALIDATION_SEEDS, 'in-domain', known);
  const shifted = collect(CONFIRMATION_SEEDS, 'shifted-dynamics', known);
  const unseenContexts = known.map(c => ({ ...c, layoutClass: 'unseen-layout-family' }));
  const unseen = collect(CONFIRMATION_SEEDS, 'unseen-layout', unseenContexts);
  const confirmation = [...shifted, ...unseen];
  const counts = fit(train);
  const regimes = {};
  for (const [name, rows] of [['in-domain', validation], ['shifted-dynamics', shifted], ['unseen-layout', unseen]]) {
    regimes[name] = {
      frequency: scores(rows, counts, 'frequency'),
      bayesian: scores(rows, counts, 'bayesian'),
      guarded: scores(rows, counts, 'guarded')
    };
  }
  // Explicit novel context probe: no matching training key must yield abstention.
  const novelContext = key({ layoutClass: 'never-seen', mechanism: 'stochastic-conveyor-v2', tile: '>', hasKey: false, action: 'forward' });
  const novelContextPrediction = predict(counts, novelContext, 'guarded');
  const decisions = {
    inDomain: evaluateDecisions(validation.map(r => r), counts, 'frequency'),
    guardedInDomain: evaluateDecisions(validation.map((r, i) => ({ ...r, scenario: Math.floor(i / 2) })), counts, 'guarded'),
    shifted: evaluateDecisions(shifted.map(r => r), counts, 'guarded')
  };
  const report = {
    schema: 'm15-3-6e-stochastic-abstention-v1', milestone: 'M15.3.6E',
    design: { trainingSeeds: TRAIN_SEEDS, validationSeeds: VALIDATION_SEEDS, confirmationSeeds: CONFIRMATION_SEEDS,
      trainingEpisodes: TRAIN_SEEDS.length, validationEpisodes: VALIDATION_SEEDS.length,
      confirmationEpisodes: CONFIRMATION_SEEDS.length, contexts: known.length,
      outcomes: OUTCOMES, samplesPerContextPerSeed: 8, estimatorFrozenAfterTraining: true,
      confirmationUsedForTuning: false, finalTest19501to19600Accessed: false },
    stochasticity: { outcomeCategories: OUTCOMES, inDomainRegime: 'stochastic categorical outcomes, not deterministic replay',
      shiftedRegime: 'changed transition probabilities under a mechanism-dynamics shift',
      unseenRegime: 'new layout-family context keys, unsupported by training' },
    thresholds: { minSupport: MIN_SUPPORT, oneSidedWilsonLower: MIN_WILSON_LOWER, riskLambda: RISK_LAMBDA },
    metricsByRegime: regimes,
    decisionComparison: decisions,
    unknownContext: { abstains: novelContextPrediction.abstain, support: novelContextPrediction.support,
      policy: 'no evidence => abstain and invoke safe fallback; never fabricate a prior-only action prediction' },
    interpretation: {
      selection: 'thresholds are fixed before confirmation; validation is in-domain only',
      limitation: 'synthetic stochastic transition generator; results are not evidence of real-world calibration or transfer',
      planner: 'decision comparison is a small one-step utility experiment, not production planner integration'
    },
    promotionAllowed: false, plannerIntegration: false
  };
  mkdirSync(resolve(outputPath, '..'), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && import.meta.url === new URL('file://' + resolve(process.argv[1])).href) {
  const outputPath = resolve(process.env.M1536E_OUTPUT ?? 'artifacts/m15-3-6e-stochastic-abstention-report.json');
  const report = runM1536E({ outputPath });
  console.log(JSON.stringify({ outputPath, schema: report.schema, metricsByRegime: report.metricsByRegime,
    decisionComparison: report.decisionComparison, unknownContext: report.unknownContext,
    finalTest19501to19600Accessed: report.design.finalTest19501to19600Accessed,
    promotionAllowed: report.promotionAllowed }, null, 2));
}
