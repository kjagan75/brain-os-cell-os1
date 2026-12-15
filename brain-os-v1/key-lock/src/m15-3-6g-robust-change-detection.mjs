import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const TRAIN_SEEDS = Array.from({ length: 24 }, (_, i) => 44001 + i);
const VALIDATION_SEEDS = Array.from({ length: 32 }, (_, i) => 45001 + i);
const CONFIRMATION_SEEDS = Array.from({ length: 64 }, (_, i) => 46001 + i);
const OUTCOMES = ['expected', 'degraded', 'hazard'];
const CONTEXTS = [
  { id: 'standard-forward', mechanism: 'standard', action: 'forward' },
  { id: 'standard-side', mechanism: 'standard', action: 'side' },
  { id: 'conveyor-forward', mechanism: 'conveyor', action: 'forward' },
  { id: 'conveyor-side', mechanism: 'conveyor', action: 'side' }
];
const SCENARIOS = [
  'stationary', 'abrupt-subtle', 'abrupt-moderate', 'abrupt-severe',
  'gradual-moderate', 'recurring-moderate', 'abrupt-beneficial'
];
const HORIZON = 180, SHIFT_START = 70, SHIFT_END = 110, WINDOW = 24;
const ALPHA_FLOOR = 0.15, BASELINE_STRENGTH = 12, BOCPD_HAZARD = 1 / 120, MAX_RUN = 120;
const HALF_LIFE = 30;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s >>>= 0; return s / 4294967296; };
}
function sample(p, random) {
  const x = random(); let sum = 0;
  for (const o of OUTCOMES) { sum += p[o]; if (x <= sum) return o; }
  return 'hazard';
}
function baseTruth(c) {
  if (c.action === 'side') return { expected: 0.62, degraded: 0.28, hazard: 0.10 };
  return c.mechanism === 'conveyor'
    ? { expected: 0.68, degraded: 0.24, hazard: 0.08 }
    : { expected: 0.86, degraded: 0.12, hazard: 0.02 };
}
function adverseTruth(c) {
  if (c.action === 'side') return { expected: 0.42, degraded: 0.30, hazard: 0.28 };
  return c.mechanism === 'conveyor'
    ? { expected: 0.48, degraded: 0.32, hazard: 0.20 }
    : { expected: 0.58, degraded: 0.27, hazard: 0.15 };
}
function beneficialTruth(c) {
  return c.action === 'side'
    ? { expected: 0.78, degraded: 0.18, hazard: 0.04 }
    : { expected: 0.95, degraded: 0.04, hazard: 0.01 };
}
function mix(a, b, w) {
  return Object.fromEntries(OUTCOMES.map(o => [o, a[o] * (1 - w) + b[o] * w]));
}
function truthAt(c, scenario, t) {
  const base = baseTruth(c), adverse = adverseTruth(c);
  if (scenario === 'stationary') return base;
  if (scenario === 'abrupt-beneficial') return t < SHIFT_START ? base : beneficialTruth(c);
  if (scenario === 'abrupt-subtle') return t < SHIFT_START ? base : mix(base, adverse, 0.35);
  if (scenario === 'abrupt-moderate') return t < SHIFT_START ? base : mix(base, adverse, 0.70);
  if (scenario === 'abrupt-severe') return t < SHIFT_START ? base : adverse;
  if (scenario === 'gradual-moderate') {
    const w = 0.70 * Math.max(0, Math.min(1, (t - SHIFT_START) / (SHIFT_END - SHIFT_START)));
    return mix(base, adverse, w);
  }
  if (scenario === 'recurring-moderate') {
    const active = (t >= SHIFT_START && t < 100) || (t >= 130 && t < 160);
    return active ? mix(base, adverse, 0.70) : base;
  }
  throw new Error('Unknown scenario: ' + scenario);
}
function collectBaseline(seeds) {
  const counts = Object.fromEntries(CONTEXTS.map(c => [c.id, Object.fromEntries(OUTCOMES.map(o => [o, 0]))]));
  for (const seed of seeds) {
    const random = rng(seed);
    for (const c of CONTEXTS) for (let t = 0; t < 300; t++) counts[c.id][sample(baseTruth(c), random)]++;
  }
  return Object.fromEntries(CONTEXTS.map(c => {
    const n = OUTCOMES.reduce((s, o) => s + counts[c.id][o], 0);
    return [c.id, Object.fromEntries(OUTCOMES.map(o => [o, (counts[c.id][o] + 0.5) / (n + 1.5)]))];
  }));
}
function makeEpisodes(seeds, baseline) {
  const out = [];
  for (const seed of seeds) for (const scenario of SCENARIOS) for (const c of CONTEXTS) {
    const salt = scenario.split('').reduce((n, ch) => (n * 33 + ch.charCodeAt(0)) >>> 0, 5381);
    const random = rng(seed ^ salt ^ c.id.length * 7919);
    const outcomes = Array.from({ length: HORIZON }, (_, t) => sample(truthAt(c, scenario, t), random));
    out.push({ seed, scenario, context: c.id, baseline: baseline[c.id], outcomes });
  }
  return out;
}
function risk(o) { return o === 'hazard' ? 1 : o === 'degraded' ? 0.5 : 0; }
function riskMoments(p) {
  const mean = p.degraded * 0.5 + p.hazard;
  const second = p.degraded * 0.25 + p.hazard;
  return { mean, sd: Math.sqrt(Math.max(1e-5, second - mean * mean)) };
}
function cusumTrace(xs, p, threshold) {
  const { mean, sd } = riskMoments(p);
  let up = 0, down = 0;
  for (let t = 0; t < xs.length; t++) {
    const z = (risk(xs[t]) - mean) / sd;
    up = Math.max(0, up + z - 0.25);
    down = Math.max(0, down - z - 0.25);
    if (Math.max(up, down) >= threshold) return t;
  }
  return -1;
}
function glrTrace(xs, p, threshold) {
  for (let t = WINDOW - 1; t < xs.length; t++) {
    const counts = Object.fromEntries(OUTCOMES.map(o => [o, 0]));
    for (let i = t - WINDOW + 1; i <= t; i++) counts[xs[i]]++;
    let llr = 0;
    for (const o of OUTCOMES) if (counts[o]) {
      const q = counts[o] / WINDOW;
      llr += counts[o] * Math.log(q / Math.max(1e-12, p[o]));
    }
    if (2 * llr >= threshold) return t;
  }
  return -1;
}
function bocpdTrace(xs, baseline, threshold) {
  const alpha0 = OUTCOMES.map(o => Math.max(ALPHA_FLOOR, baseline[o] * BASELINE_STRENGTH));
  const alphaSum = alpha0.reduce((a, b) => a + b, 0);
  let posterior = [1];
  let counts = [OUTCOMES.map(() => 0)];
  for (let t = 0; t < xs.length; t++) {
    const k = OUTCOMES.indexOf(xs[t]);
    const pred0 = alpha0[k] / alphaSum;
    let cp = 0;
    const growth = Array(Math.min(MAX_RUN + 1, posterior.length + 1)).fill(0);
    const nextCounts = Array.from({ length: growth.length }, () => OUTCOMES.map(() => 0));
    for (let r = 0; r < posterior.length; r++) {
      const n = counts[r].reduce((a, b) => a + b, 0);
      const pred = (alpha0[k] + counts[r][k]) / (alphaSum + n);
      const mass = posterior[r] * pred;
      cp += mass * BOCPD_HAZARD;
      const nr = Math.min(MAX_RUN, r + 1);
      growth[nr] += mass * (1 - BOCPD_HAZARD);
    }
    growth[0] = cp;
    const total = growth.reduce((a, b) => a + b, 0) || 1;
    posterior = growth.map(x => x / total);
    // Keep sufficient statistics aligned with the run-length posterior.
    for (let r = 1; r < posterior.length; r++) {
      const previous = counts[Math.min(r - 1, counts.length - 1)] ?? OUTCOMES.map(() => 0);
      nextCounts[r] = previous.slice();
      nextCounts[r][k]++;
    }
    counts = nextCounts;
    const shortRunMass = posterior.slice(0, 4).reduce((a, b) => a + b, 0);
    if (t >= WINDOW - 1 && shortRunMass >= threshold) return t;
  }
  return -1;
}
function detect(e, method, threshold) {
  if (method === 'cusum') return cusumTrace(e.outcomes, e.baseline, threshold);
  if (method === 'glr') return glrTrace(e.outcomes, e.baseline, threshold);
  return bocpdTrace(e.outcomes, e.baseline, threshold);
}
function shiftStart(s) { return s === 'stationary' ? Infinity : SHIFT_START; }
function summarize(episodes, method, threshold) {
  let stationaryN = 0, stationaryAlarms = 0, shiftedN = 0, detected = 0, delays = 0;
  let preShiftFalse = 0, totalAlarms = 0;
  const byScenario = {};
  for (const e of episodes) {
    const alarm = detect(e, method, threshold), start = shiftStart(e.scenario);
    if (alarm >= 0) totalAlarms++;
    if (e.scenario === 'stationary') {
      stationaryN++;
      if (alarm >= 0) stationaryAlarms++;
    } else {
      shiftedN++;
      if (alarm >= 0 && alarm < start) preShiftFalse++;
      if (alarm >= start) { detected++; delays += alarm - start; }
    }
    const row = byScenario[e.scenario] ??= { episodes: 0, detected: 0, delays: 0, preShiftFalse: 0 };
    row.episodes++;
    if (e.scenario !== 'stationary' && alarm >= start) { row.detected++; row.delays += alarm - start; }
    if (e.scenario !== 'stationary' && alarm >= 0 && alarm < start) row.preShiftFalse++;
  }
  for (const row of Object.values(byScenario)) {
    row.detectionRate = row.episodes ? row.detected / row.episodes : null;
    row.meanDetectionDelay = row.detected ? row.delays / row.detected : null;
    delete row.detected; delete row.delays;
  }
  return {
    episodes: episodes.length, detectionRate: shiftedN ? detected / shiftedN : null,
    meanDetectionDelay: detected ? delays / detected : null,
    stationaryFalseAlarmRate: stationaryN ? stationaryAlarms / stationaryN : null,
    preShiftFalseAlarmRate: shiftedN ? preShiftFalse / shiftedN : null,
    overallAlarmRate: episodes.length ? totalAlarms / episodes.length : null,
    byScenario
  };
}
function tune(episodes, method, candidates) {
  const rows = candidates.map(threshold => {
    const m = summarize(episodes, method, threshold);
    const adverse = ['abrupt-subtle', 'abrupt-moderate', 'abrupt-severe', 'gradual-moderate', 'recurring-moderate'];
    const subset = episodes.filter(e => adverse.includes(e.scenario));
    const adverseMetrics = summarize(subset, method, threshold);
    const delayPenalty = (adverseMetrics.meanDetectionDelay ?? HORIZON) / HORIZON;
    const score = (adverseMetrics.detectionRate ?? 0) - 1.5 * (m.stationaryFalseAlarmRate ?? 1)
      - 1.0 * (m.preShiftFalseAlarmRate ?? 1) - 0.15 * delayPenalty;
    return { threshold, metrics: m, score };
  });
  const feasible = rows.filter(r => r.metrics.stationaryFalseAlarmRate <= 0.05 && r.metrics.preShiftFalseAlarmRate <= 0.05);
  const pool = feasible.length ? feasible : rows;
  const best = pool.reduce((a, b) => {
    if (!a) return b;
    if (!feasible.length) {
      const af = (a.metrics.stationaryFalseAlarmRate ?? 1) + (a.metrics.preShiftFalseAlarmRate ?? 1);
      const bf = (b.metrics.stationaryFalseAlarmRate ?? 1) + (b.metrics.preShiftFalseAlarmRate ?? 1);
      if (bf !== af) return bf < af ? b : a;
    }
    return b.score > a.score ? b : a;
  }, null);
  return { threshold: best.threshold, validationScore: best.score, validationMetrics: best.metrics,
    targetStationaryFalseAlarmRate: 0.05, targetPreShiftFalseAlarmRate: 0.05,
    bothFalseAlarmTargetsMet: feasible.length > 0, candidateCount: candidates.length };
}
function scorePredictions(rows) {
  if (!rows.length) return { count: 0, brier: null, logLoss: null, ece: null, accuracy: null };
  let brier = 0, logLoss = 0, correct = 0;
  const bins = Array.from({ length: 10 }, () => ({ n: 0, confidence: 0, correct: 0 }));
  for (const r of rows) {
    const truth = r.probabilities[ r.outcome ];
    brier += OUTCOMES.reduce((s, o) => s + (r.probabilities[o] - (r.outcome === o ? 1 : 0)) ** 2, 0);
    logLoss -= Math.log(Math.max(1e-12, truth));
    const predicted = OUTCOMES.reduce((a, o) => r.probabilities[o] > r.probabilities[a] ? o : a, OUTCOMES[0]);
    const ok = predicted === r.outcome;
    if (ok) correct++;
    const confidence = r.probabilities[predicted];
    const bin = bins[Math.min(9, Math.floor(confidence * 10))];
    bin.n++; bin.confidence += confidence; bin.correct += ok ? 1 : 0;
  }
  const ece = bins.reduce((s, b) => s + (b.n / rows.length) * (b.n ? Math.abs(b.correct / b.n - b.confidence / b.n) : 0), 0);
  return { count: rows.length, brier: brier / rows.length, logLoss: logLoss / rows.length, ece, accuracy: correct / rows.length };
}
function adaptiveEvaluate(episodes, method, threshold) {
  const adaptiveRows = [], frozenRows = [], confidenceRecovery = [];
  for (const e of episodes) {
    if (e.scenario === 'stationary') continue;
    const alarm = detect(e, method, threshold);
    if (alarm < shiftStart(e.scenario)) continue;
    const counts = Object.fromEntries(OUTCOMES.map(o => [o, 0]));
    const queue = [];
    let fresh = 0;
    for (let t = alarm; t < HORIZON; t++) {
      const age = t - alarm;
      const priorWeight = BASELINE_STRENGTH * Math.exp(-Math.LN2 * age / HALF_LIFE);
      const n = queue.length;
      const denom = n + priorWeight + 1.5;
      const probabilities = Object.fromEntries(OUTCOMES.map(o => [o,
        (counts[o] + priorWeight * e.baseline[o] + 0.5) / denom]));
      const outcome = e.outcomes[t];
      adaptiveRows.push({ probabilities, outcome });
      frozenRows.push({ probabilities: e.baseline, outcome });
      const confidence = Math.max(...OUTCOMES.map(o => probabilities[o]));
      if (age === 0) confidenceRecovery.push({ firstConfidence: confidence, alarm, scenario: e.scenario });
      counts[outcome]++;
      queue.push(outcome); fresh++;
      if (queue.length > WINDOW) counts[queue.shift()]--;
    }
  }
  return {
    evaluatedEpisodes: confidenceRecovery.length,
    adaptive: scorePredictions(adaptiveRows),
    frozenBaseline: scorePredictions(frozenRows),
    meanInitialMaxProbability: confidenceRecovery.length
      ? confidenceRecovery.reduce((s, r) => s + r.firstConfidence, 0) / confidenceRecovery.length : null,
    postAlarmObservationCount: adaptiveRows.length,
    updateWindow: WINDOW,
    priorHalfLifeSteps: HALF_LIFE
  };
}
function assertPartitions() {
  const all = [...TRAIN_SEEDS, ...VALIDATION_SEEDS, ...CONFIRMATION_SEEDS];
  if (new Set(all).size !== all.length) throw new Error('G seed partitions overlap');
  if (all.some(s => s >= 19501 && s <= 19600)) throw new Error('G must not access the C final-test seeds');
}
export function runM1536G({ outputPath = resolve('artifacts/m15-3-6g-robust-change-detection-report.json') } = {}) {
  assertPartitions();
  const baseline = collectBaseline(TRAIN_SEEDS);
  const validation = makeEpisodes(VALIDATION_SEEDS, baseline);
  const confirmation = makeEpisodes(CONFIRMATION_SEEDS, baseline);
  const methods = {
    cusum: { candidates: [8, 10, 12, 15, 18, 22, 26, 30, 36, 45] },
    glr: { candidates: [12, 16, 20, 24, 30, 36, 45, 54, 64, 80] },
    bocpd: { candidates: [0.08, 0.10, 0.12, 0.15, 0.18, 0.22, 0.28, 0.35, 0.45, 0.60, 0.75] }
  };
  const thresholds = {}, results = {}, adaptive = {};
  for (const [method, config] of Object.entries(methods)) {
    thresholds[method] = tune(validation, method, config.candidates);
    results[method] = summarize(confirmation, method, thresholds[method].threshold);
    adaptive[method] = adaptiveEvaluate(confirmation, method, thresholds[method].threshold);
  }
  const report = {
    schema: 'm15-3-6g-robust-change-detection-v1',
    milestone: 'M15.3.6G',
    design: {
      trainingSeeds: TRAIN_SEEDS, validationSeeds: VALIDATION_SEEDS, confirmationSeeds: CONFIRMATION_SEEDS,
      trainingSeedCount: TRAIN_SEEDS.length, validationSeedCount: VALIDATION_SEEDS.length,
      confirmationSeedCount: CONFIRMATION_SEEDS.length, contexts: CONTEXTS.map(c => c.id),
      scenarios: SCENARIOS, horizon: HORIZON, shiftStart: SHIFT_START, gradualShiftEnd: SHIFT_END,
      confirmationUsedForTuning: false, finalTest19501to19600Accessed: false,
      baselineFrozenFromTraining: true
    },
    models: {
      cusum: 'Two-sided Page CUSUM on ordinal risk; expected=0, degraded=0.5, hazard=1.',
      glr: 'Sliding-window multinomial likelihood-ratio scan against frozen context-specific baseline.',
      bocpd: 'Bayesian online change-point detection with categorical Dirichlet-multinomial predictive likelihood and constant run-length hazard; short-run posterior mass is the alarm statistic.'
    },
    tuning: { validationOnly: true, thresholds },
    confirmation: results,
    adaptiveConfidence: adaptive,
    acceptance: {
      detectionRateTarget: 0.80, stationaryFalseAlarmRateMax: 0.05,
      preShiftFalseAlarmRateMax: 0.05, meanDetectionDelayMax: 25,
      calibrationEceMax: 0.10,
      promotionAllowed: false
    },
    limitations: [
      'Controlled synthetic categorical streams; not evidence of real-world calibration.',
      'A single alarm per episode is scored; recurring-shift re-detection is not yet a separate acceptance criterion.',
      'CUSUM uses ordinal risk and is not expected to detect beneficial shifts reliably.',
      'No planner integration, persistence changes, or production online learning.'
    ],
    promotionAllowed: false,
    plannerIntegration: false,
    finalTest19501to19600Accessed: false
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && import.meta.url === new URL('file://' + resolve(process.argv[1])).href) {
  const r = runM1536G({ outputPath: resolve(process.env.M1536G_OUTPUT ?? 'artifacts/m15-3-6g-robust-change-detection-report.json') });
  console.log(JSON.stringify({ thresholds: r.tuning.thresholds, confirmation: r.confirmation,
    adaptiveConfidence: r.adaptiveConfidence, acceptance: r.acceptance }, null, 2));
}
