import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const TRAIN_SEEDS = Array.from({ length: 24 }, (_, i) => 41001 + i);
const VALIDATION_SEEDS = Array.from({ length: 24 }, (_, i) => 42001 + i);
const CONFIRMATION_SEEDS = Array.from({ length: 48 }, (_, i) => 43001 + i);
const OUTCOMES = ['expected', 'degraded', 'hazard'];
const CONTEXTS = [
  { id: 'standard-forward', mechanism: 'standard', action: 'forward' },
  { id: 'standard-side', mechanism: 'standard', action: 'side' },
  { id: 'conveyor-forward', mechanism: 'conveyor', action: 'forward' },
  { id: 'conveyor-side', mechanism: 'conveyor', action: 'side' }
];
const HORIZON = 180;
const SHIFT_START = 70;
const SHIFT_END = 110;
const WINDOW = 24;
const PRIOR_STRENGTH = 24;
const HALF_LIFE = 30;
const FLOOR = 1e-12;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s >>>= 0; return s / 4294967296; };
}
function sample(probabilities, random) {
  const x = random(); let sum = 0;
  for (const outcome of OUTCOMES) { sum += probabilities[outcome]; if (x <= sum) return outcome; }
  return OUTCOMES.at(-1);
}
function baseTruth(context) {
  if (context.action === 'side') return { expected: 0.62, degraded: 0.28, hazard: 0.10 };
  return context.mechanism === 'conveyor'
    ? { expected: 0.68, degraded: 0.24, hazard: 0.08 }
    : { expected: 0.86, degraded: 0.12, hazard: 0.02 };
}
function shiftedTruth(context) {
  if (context.action === 'side') return { expected: 0.42, degraded: 0.30, hazard: 0.28 };
  return context.mechanism === 'conveyor'
    ? { expected: 0.48, degraded: 0.32, hazard: 0.20 }
    : { expected: 0.58, degraded: 0.27, hazard: 0.15 };
}
function mix(a, b, weight) {
  return Object.fromEntries(OUTCOMES.map(o => [o, a[o] * (1 - weight) + b[o] * weight]));
}
function truthAt(context, scenario, t) {
  const base = baseTruth(context), shifted = shiftedTruth(context);
  if (scenario === 'stationary') return base;
  if (scenario === 'abrupt') return t < SHIFT_START ? base : shifted;
  if (scenario === 'gradual') {
    const w = Math.max(0, Math.min(1, (t - SHIFT_START) / (SHIFT_END - SHIFT_START)));
    return mix(base, shifted, w);
  }
  if (scenario === 'recurring') return (t >= SHIFT_START && t < 100) || (t >= 130 && t < 160) ? shifted : base;
  throw new Error('Unknown scenario ' + scenario);
}
function collectTraining(seeds) {
  const counts = Object.fromEntries(CONTEXTS.map(c => [c.id, Object.fromEntries(OUTCOMES.map(o => [o, 0]))]));
  for (const seed of seeds) {
    const random = rng(seed);
    for (const context of CONTEXTS) for (let t = 0; t < 240; t++) {
      counts[context.id][sample(baseTruth(context), random)]++;
    }
  }
  return Object.fromEntries(CONTEXTS.map(c => {
    const values = counts[c.id], total = OUTCOMES.reduce((n, o) => n + values[o], 0);
    return [c.id, Object.fromEntries(OUTCOMES.map(o => [o, (values[o] + 0.5) / (total + 1.5)]))];
  }));
}
function streamEpisodes(seeds, scenarios, baseline) {
  const episodes = [];
  for (const seed of seeds) for (const scenario of scenarios) for (const context of CONTEXTS) {
    const random = rng(seed ^ scenario.split('').reduce((n, c) => (n * 33 + c.charCodeAt(0)) >>> 0, 5381) ^ context.id.length * 7919);
    const outcomes = [];
    for (let t = 0; t < HORIZON; t++) outcomes.push(sample(truthAt(context, scenario, t), random));
    episodes.push({ seed, scenario, context: context.id, baseline: baseline[context.id], outcomes });
  }
  return episodes;
}
function risk(outcome) { return outcome === 'hazard' ? 1 : outcome === 'degraded' ? 0.5 : 0; }
function meanAndSd(p) {
  const mean = p.expected * 0 + p.degraded * 0.5 + p.hazard;
  const second = p.degraded * 0.25 + p.hazard;
  return { mean, sd: Math.sqrt(Math.max(1e-6, second - mean * mean)) };
}
function cusumTrace(outcomes, baseline, threshold) {
  const { mean, sd } = meanAndSd(baseline);
  let up = 0, down = 0;
  for (let t = 0; t < outcomes.length; t++) {
    const z = (risk(outcomes[t]) - mean) / sd;
    up = Math.max(0, up + z - 0.25);
    down = Math.max(0, down - z - 0.25);
    if (Math.max(up, down) >= threshold) return t;
  }
  return -1;
}
function glrTrace(outcomes, baseline, threshold) {
  for (let t = WINDOW - 1; t < outcomes.length; t++) {
    const counts = Object.fromEntries(OUTCOMES.map(o => [o, 0]));
    for (let i = t - WINDOW + 1; i <= t; i++) counts[outcomes[i]]++;
    let statistic = 0;
    for (const o of OUTCOMES) if (counts[o]) {
      const observed = counts[o] / WINDOW;
      statistic += counts[o] * Math.log(observed / Math.max(FLOOR, baseline[o]));
    }
    if (2 * statistic >= threshold) return t;
  }
  return -1;
}
function detect(episode, method, threshold) {
  return method === 'cusum'
    ? cusumTrace(episode.outcomes, episode.baseline, threshold)
    : glrTrace(episode.outcomes, episode.baseline, threshold);
}
function firstShift(scenario) {
  return scenario === 'stationary' ? Infinity : SHIFT_START;
}
function summarize(episodes, method, threshold) {
  let falseAlarms = 0, stationaryFalseAlarms = 0, shifted = 0, detected = 0, delayTotal = 0, late = 0, stationaryN = 0;
  for (const episode of episodes) {
    const alarm = detect(episode, method, threshold), start = firstShift(episode.scenario);
    if (episode.scenario === 'stationary') {
      stationaryN++;
      if (alarm >= 0) { falseAlarms++; stationaryFalseAlarms++; }
    } else {
      shifted++;
      if (alarm >= 0 && alarm < start) falseAlarms++;
      if (alarm >= start && alarm <= HORIZON - 1) { detected++; delayTotal += alarm - start; }
      else late++;
    }
  }
  const total = episodes.length;
  return { episodes: total, shiftedEpisodes: shifted, detectionRate: shifted ? detected / shifted : null,
    meanDetectionDelay: detected ? delayTotal / detected : null, missedOrLate: late,
    falseAlarmRate: total ? falseAlarms / total : 0, stationaryFalseAlarmRate: stationaryN ? stationaryFalseAlarms / stationaryN : null };
}
function tune(episodes, method, thresholds) {
  const targetStationaryFalseAlarmRate = 0.05;
  const candidates = thresholds.map(threshold => {
    const metrics = summarize(episodes, method, threshold);
    const score = (metrics.detectionRate ?? 0) - 2.0 * metrics.falseAlarmRate
      - 0.20 * ((metrics.meanDetectionDelay ?? HORIZON) / HORIZON);
    return { threshold, score, metrics };
  });
  const feasible = candidates.filter(c => c.metrics.stationaryFalseAlarmRate <= targetStationaryFalseAlarmRate);
  const pool = feasible.length ? feasible : candidates;
  const best = pool.reduce((a, b) => {
    if (!a) return b;
    if (!feasible.length && b.metrics.stationaryFalseAlarmRate !== a.metrics.stationaryFalseAlarmRate)
      return b.metrics.stationaryFalseAlarmRate < a.metrics.stationaryFalseAlarmRate ? b : a;
    return b.score > a.score ? b : a;
  }, null);
  return { ...best, targetStationaryFalseAlarmRate, targetMetOnValidation: feasible.length > 0,
    candidateCount: candidates.length };
}
function adaptiveTrace(episode, detectorTime) {
  const counts = Object.fromEntries(OUTCOMES.map(o => [o, 0]));
  const predictions = [];
  const recent = [];
  let fresh = 0, brierSum = 0, preConfidence = 1, postConfidence = null, recoveryTime = null;
  for (let t = 0; t < episode.outcomes.length; t++) {
    if (detectorTime >= 0 && t >= detectorTime) {
      const age = t - detectorTime;
      const priorWeight = PRIOR_STRENGTH * Math.exp(-Math.LN2 * age / HALF_LIFE);
      const n = Math.min(WINDOW, fresh);
      const denominator = n + priorWeight + 1.5;
      const probabilities = Object.fromEntries(OUTCOMES.map(o => [o, (counts[o] + priorWeight * episode.baseline[o] + 0.5) / denominator]));
      const confidence = (n / (n + 8)) * (1 - priorWeight / (priorWeight + n + 8));
      if (postConfidence === null) postConfidence = confidence;
      if (recoveryTime === null && confidence >= 0.60) recoveryTime = age;
      const outcome = episode.outcomes[t];
      brierSum += OUTCOMES.reduce((sum, o) => sum + (probabilities[o] - (outcome === o ? 1 : 0)) ** 2, 0);
      predictions.push({ t, probabilities, confidence });
    } else {
      // Until change detection, the frozen in-domain model remains in use.
      const outcome = episode.outcomes[t];
      brierSum += OUTCOMES.reduce((sum, o) => sum + (episode.baseline[o] - (outcome === o ? 1 : 0)) ** 2, 0);
      predictions.push({ t, probabilities: episode.baseline, confidence: 1 });
    }
    const outcome = episode.outcomes[t];
    if (detectorTime >= 0 && t >= detectorTime) {
      recent.push(outcome); counts[outcome]++; fresh++;
      if (recent.length > WINDOW) counts[recent.shift()]--;
    }
  }
  return { predictions, postDetectionBrier: predictions.filter(p => detectorTime >= 0 && p.t >= detectorTime).length
      ? predictions.filter(p => detectorTime >= 0 && p.t >= detectorTime).reduce((sum, p) => {
        const outcome = episode.outcomes[p.t];
        return sum + OUTCOMES.reduce((s, o) => s + (p.probabilities[o] - (outcome === o ? 1 : 0)) ** 2, 0);
      }, 0) / predictions.filter(p => p.t >= detectorTime).length : null,
    preConfidence, initialAdaptiveConfidence: postConfidence, recoveryTime,
    fullStreamBrier: brierSum / HORIZON };
}
function aggregateAdaptive(episodes, method, threshold) {
  const rows = [];
  for (const episode of episodes) {
    const alarm = detect(episode, method, threshold);
    if (episode.scenario === 'stationary' || alarm < 0 || alarm < firstShift(episode.scenario)) continue;
    const result = adaptiveTrace(episode, alarm);
    if (result.postDetectionBrier !== null) rows.push(result);
  }
  return { evaluatedEpisodes: rows.length,
    meanPostDetectionBrier: rows.length ? rows.reduce((s, r) => s + r.postDetectionBrier, 0) / rows.length : null,
    meanInitialAdaptiveConfidence: rows.length ? rows.reduce((s, r) => s + r.initialAdaptiveConfidence, 0) / rows.length : null,
    medianConfidenceRecoverySteps: rows.filter(r => r.recoveryTime !== null).length
      ? rows.map(r => r.recoveryTime).filter(x => x !== null).sort((a,b) => a-b)[Math.floor(rows.filter(r => r.recoveryTime !== null).length / 2)] : null };
}
function assertDisjoint() {
  const all = [...TRAIN_SEEDS, ...VALIDATION_SEEDS, ...CONFIRMATION_SEEDS];
  if (new Set(all).size !== all.length) throw new Error('M15.3.6F seed partitions overlap');
}
export function runM1536F({ outputPath = resolve('artifacts/m15-3-6f-distribution-shift-report.json') } = {}) {
  assertDisjoint();
  const baseline = collectTraining(TRAIN_SEEDS);
  const scenarios = ['stationary', 'abrupt', 'gradual', 'recurring'];
  const validation = streamEpisodes(VALIDATION_SEEDS, scenarios, baseline);
  const confirmation = streamEpisodes(CONFIRMATION_SEEDS, scenarios, baseline);
  const tuned = {
    cusum: tune(validation, 'cusum', [8, 10, 12, 15, 18, 22, 26, 30, 36, 45]),
    glr: tune(validation, 'glr', [10, 12, 16, 20, 24, 30, 36, 45, 54, 64])
  };
  const confirmationMetrics = {};
  const adaptive = {};
  for (const method of ['cusum', 'glr']) {
    confirmationMetrics[method] = summarize(confirmation, method, tuned[method].threshold);
    confirmationMetrics[method].byScenario = Object.fromEntries(scenarios.map(s => [s,
      summarize(confirmation.filter(e => e.scenario === s), method, tuned[method].threshold)]));
    adaptive[method] = aggregateAdaptive(confirmation, method, tuned[method].threshold);
  }
  const report = {
    schema: 'm15-3-6f-distribution-shift-adaptive-confidence-v1',
    milestone: 'M15.3.6F',
    design: { trainingSeeds: TRAIN_SEEDS, validationSeeds: VALIDATION_SEEDS, confirmationSeeds: CONFIRMATION_SEEDS,
      trainingEpisodes: TRAIN_SEEDS.length, validationEpisodes: VALIDATION_SEEDS.length,
      confirmationEpisodes: CONFIRMATION_SEEDS.length, contexts: CONTEXTS.map(c => c.id),
      horizon: HORIZON, shiftStart: SHIFT_START, gradualShiftEnd: SHIFT_END,
      confirmationUsedForTuning: false, finalTest19501to19600Accessed: false,
      baselineFrozenFromTraining: true },
    methods: {
      cusum: 'Two-sided Page CUSUM over standardised ordinal risk score (expected=0, degraded=0.5, hazard=1).',
      glr: 'Sliding-window multinomial likelihood-ratio scan against the frozen baseline; window=24.',
      adaptiveConfidence: 'After a confirmed alarm, exponentially decay old-regime pseudo-count weight and update from fresh post-alarm outcomes.'
    },
    thresholds: { tunedOnValidationOnly: Object.fromEntries(Object.entries(tuned).map(([k,v]) => [k, { threshold:v.threshold, validationScore:v.score, validationMetrics:v.metrics, targetStationaryFalseAlarmRate:v.targetStationaryFalseAlarmRate, targetMetOnValidation:v.targetMetOnValidation, candidateCount:v.candidateCount }])),
      cusumDriftAllowance: 0.25, glrWindow: WINDOW, priorStrength: PRIOR_STRENGTH, priorHalfLifeSteps: HALF_LIFE },
    confirmation: confirmationMetrics,
    adaptiveConfidence: adaptive,
    limitations: ['Synthetic categorical transition generator; no real-world calibration claim.',
      'Gradual and recurring shifts are controlled simulations, not naturally collected environment traces.',
      'Alarm thresholds are selected on validation and frozen before confirmation.',
      'No planner integration, online production learning, or promotion is enabled.'],
    promotionAllowed: false,
    plannerIntegration: false
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && import.meta.url === new URL('file://' + resolve(process.argv[1])).href) {
  const outputPath = resolve(process.env.M1536F_OUTPUT ?? 'artifacts/m15-3-6f-distribution-shift-report.json');
  const r = runM1536F({ outputPath });
  console.log(JSON.stringify({ schema:r.schema, thresholds:r.thresholds.tunedOnValidationOnly,
    confirmation:r.confirmation, adaptiveConfidence:r.adaptiveConfidence,
    finalTest19501to19600Accessed:r.design.finalTest19501to19600Accessed,
    promotionAllowed:r.promotionAllowed }, null, 2));
}
