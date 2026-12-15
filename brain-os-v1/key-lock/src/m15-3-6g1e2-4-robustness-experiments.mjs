import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
// M15.3.6G.1E.2.4 — deterministic stress-test harness.
// Synthetic diagnostic only. The likelihood ratio uses a matched alternative model;
// results therefore do not establish blind or real-world detector performance.

export const ROBUSTNESS_DESIGN = Object.freeze({
  schema: 'm15.3.6g1e2-4-v1',
  contexts: ['standard-forward', 'standard-side', 'conveyor-forward', 'conveyor-side'],
  regimes: ['subtle-abrupt', 'moderate-abrupt', 'gradual', 'delayed-state', 'recurring'],
  conditions: ['clean', 'autocorrelation', 'missingness', 'sensor-noise', 'class-imbalance', 'baseline-drift', 'compound'],
  confirmationSeeds: Array.from({ length: 64 }, (_, i) => 85001 + i),
  reservedSeeds: [19501, 19600],
  horizon: 180,
  onset: 70,
  threshold: 5,
  autocorrelationRho: 0.65,
  missingProbability: 0.15,
  sensorFlipProbability: 0.10,
  bootstrapReplicates: 1000
});

const CATS = ['expected', 'degraded', 'hazard'];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const mix = (a, b, w) => Object.fromEntries(CATS.map(k => [k, a[k] * (1 - w) + b[k] * w]));
const normalize = p => { const z = CATS.reduce((s, k) => s + p[k], 0); return Object.fromEntries(CATS.map(k => [k, p[k] / z])); };

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function baseline(context) {
  return context.endsWith('side')
    ? { expected: 0.62, degraded: 0.28, hazard: 0.10 }
    : context.startsWith('conveyor')
      ? { expected: 0.68, degraded: 0.24, hazard: 0.08 }
      : { expected: 0.86, degraded: 0.12, hazard: 0.02 };
}
function shifted(context, regime) {
  const b = baseline(context);
  const d = regime === 'subtle-abrupt' ? 0.06 : regime === 'moderate-abrupt' ? 0.22 : 0.22;
  const g = regime === 'subtle-abrupt' ? 0.035 : 0.12;
  const h = regime === 'subtle-abrupt' ? 0.025 : 0.10;
  return { expected: b.expected - d, degraded: b.degraded + g, hazard: b.hazard + h };
}
function distribution(context, regime, t) {
  const b = baseline(context), q = shifted(context, regime);
  if (regime === 'stationary' || t < 70) return b;
  if (regime === 'subtle-abrupt' || regime === 'moderate-abrupt') return q;
  if (regime === 'gradual') return mix(b, q, clamp((t - 70) / 55, 0, 1));
  if (regime === 'delayed-state') return t < 94 ? b : mix(b, q, clamp((t - 94) / 12, 0, 1));
  return (t >= 70 && t < 98) || (t >= 130 && t < 158) ? q : b;
}
function draw(p, random) {
  const u = random(); let sum = 0;
  for (const k of CATS) { sum += p[k]; if (u <= sum) return k; }
  return 'hazard';
}
function stressDistribution(p, condition, t) {
  let out = { ...p };
  if (condition === 'class-imbalance' || condition === 'compound') {
    out = normalize({ expected: out.expected * 1.15, degraded: out.degraded * 1.1, hazard: out.hazard * 0.55 });
  }
  if (condition === 'baseline-drift' || condition === 'compound') {
    const drift = { expected: 0.76, degraded: 0.19, hazard: 0.05 };
    out = mix(out, drift, clamp(t / 180, 0, 0.22));
  }
  return out;
}
function sampleTrajectory(seed, context, regime, condition) {
  const salt = [...context + '|' + regime + '|' + condition].reduce((n, ch) => (n * 33 + ch.charCodeAt(0)) >>> 0, 5381);
  const random = rng(seed ^ salt);
  const out = [];
  let previous = 'expected', missingRun = 0;
  for (let t = 0; t < 180; t++) {
    const p = stressDistribution(distribution(context, regime, t), condition, t);
    let value = draw(p, random);
    if (condition === 'autocorrelation' || condition === 'compound') {
      if (random() < 0.65) value = previous;
    }
    if (condition === 'sensor-noise' || condition === 'compound') {
      if (random() < 0.10) value = CATS[(CATS.indexOf(value) + 1) % CATS.length];
    }
    if (condition === 'missingness' || condition === 'compound') {
      const burstStart = t % 47 === 0;
      if (burstStart) missingRun = 3 + Math.floor(random() * 5);
      if (missingRun > 0) { value = null; missingRun--; }
      else if (random() < 0.15) value = null;
    }
    out.push(value);
    if (value !== null) previous = value;
  }
  return out;
}
function logEvidence(value, context, regime) {
  const p = baseline(context), q = shifted(context, regime);
  return Math.log(q[value] / p[value]);
}
function detect(sequence, context, regime, condition) {
  let score = 0, firstAlarm = null, observed = 0;
  for (let t = 0; t < sequence.length; t++) {
    const value = sequence[t];
    if (value === null) continue;
    observed++;
    score = Math.max(0, score + logEvidence(value, context, regime));
    if (firstAlarm === null && score >= 5) firstAlarm = t;
  }
  const active = regime === 'delayed-state' ? 94 : 70;
  const segments = regime === 'recurring' ? [[70, 98], [130, 158]] : [[active, 180]];
  const hits = segments.filter(([start, end]) => firstAlarm !== null && firstAlarm >= start && firstAlarm < end).length;
  const delay = firstAlarm === null ? null : firstAlarm - active;
  return { detected: hits > 0, delay, firstAlarm, observedFraction: observed / sequence.length };
}
function percentile(sorted, p) {
  if (!sorted.length) return null;
  const x = (sorted.length - 1) * p, lo = Math.floor(x), hi = Math.ceil(x);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (x - lo);
}
function bootstrap(rows, field, seed) {
  let state = seed >>> 0;
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 4294967296; };
  const values = [];
  for (let b = 0; b < 1000; b++) {
    let total = 0;
    for (let i = 0; i < rows.length; i++) total += rows[Math.floor(random() * rows.length)][field];
    values.push(total / rows.length);
  }
  values.sort((a, b) => a - b);
  return { lower95: percentile(values, 0.025), upper95: percentile(values, 0.975), method: 'seed-cluster percentile bootstrap', replicates: 1000 };
}

export function runRobustnessExperiments({ seeds = ROBUSTNESS_DESIGN.confirmationSeeds } = {}) {
  if (!Array.isArray(seeds) || seeds.length < 20 || new Set(seeds).size !== seeds.length) {
    throw new TypeError('at least 20 unique confirmation seeds are required');
  }
  if (seeds.some(seed => !Number.isInteger(seed) || (seed >= 19501 && seed <= 19600))) {
    throw new RangeError('invalid or reserved final-test seed supplied');
  }
  const strata = [];
  for (const context of ROBUSTNESS_DESIGN.contexts) {
    for (const regime of ROBUSTNESS_DESIGN.regimes) {
      for (const condition of ROBUSTNESS_DESIGN.conditions) {
        const rows = seeds.map(seed => {
          const result = detect(sampleTrajectory(seed, context, regime, condition), context, regime, condition);
          return { seed, detected: result.detected ? 1 : 0, delay: result.delay, observedFraction: result.observedFraction };
        });
        const detection = rows.reduce((s, row) => s + row.detected, 0) / rows.length;
        const delays = rows.filter(row => row.delay !== null).map(row => row.delay);
        const meanDelay = delays.length ? delays.reduce((s, x) => s + x, 0) / delays.length : null;
        const observedFraction = rows.reduce((s, row) => s + row.observedFraction, 0) / rows.length;
        strata.push({
          context, regime, condition, seeds: rows.length, detection, meanDelay,
          detectionInterval: bootstrap(rows, 'detected', 86001),
          observedFraction,
          interpretation: condition === 'clean' ? 'clean reference' : 'stress condition; compare only with matching context/regime clean reference',
          promotable: false
        });
      }
    }
  }
  const stationaryFalseAlarm = [];
  for (const context of ROBUSTNESS_DESIGN.contexts) {
    for (const condition of ROBUSTNESS_DESIGN.conditions) {
      const rows = seeds.map(seed => {
        const sequence = sampleTrajectory(seed, context, 'stationary', condition);
        const result = detect(sequence, context, 'moderate-abrupt', condition);
        return { seed, alarm: result.firstAlarm !== null ? 1 : 0 };
      });
      stationaryFalseAlarm.push({
        context, condition, falseAlarm: rows.reduce((s, row) => s + row.alarm, 0) / rows.length,
        interval: bootstrap(rows, 'alarm', 87001), seeds: rows.length
      });
    }
  }
  const cleanIndex = new Map(strata.filter(x => x.condition === 'clean').map(x => [x.context + '|' + x.regime, x]));
  const comparisons = strata.filter(x => x.condition !== 'clean').map(row => {
    const clean = cleanIndex.get(row.context + '|' + row.regime);
    return {
      context: row.context, regime: row.regime, condition: row.condition,
      cleanDetection: clean.detection, stressedDetection: row.detection,
      detectionChange: row.detection - clean.detection,
      cleanDelay: clean.meanDelay, stressedDelay: row.meanDelay,
      observedFraction: row.observedFraction
    };
  });
  return {
    schema: ROBUSTNESS_DESIGN.schema,
    milestone: 'M15.3.6G.1E.2.4',
    design: {
      contexts: ROBUSTNESS_DESIGN.contexts, regimes: ROBUSTNESS_DESIGN.regimes,
      conditions: ROBUSTNESS_DESIGN.conditions, confirmationSeeds: seeds,
      horizon: 180, threshold: 5, thresholdFrozenBeforeExperiment: true,
      matchedAlternativeLikelihood: true, finalTestSeedsAccessed: false,
      confidenceUnit: 'independent seed trajectory cluster'
    },
    strata, stationaryFalseAlarm, comparisons,
    summary: {
      stratumCount: strata.length,
      stationaryFalseAlarmStratumCount: stationaryFalseAlarm.length,
      conditionsTested: ROBUSTNESS_DESIGN.conditions,
      automaticPromotion: false,
      candidateStatus: 'diagnostic-only; no promotion decision',
      limitations: [
        'Synthetic observations only; no real sensor or production validity.',
        'The detector uses a matched, known alternative distribution, giving it oracle information.',
        'The fixed threshold is inherited as a diagnostic setting, not independently calibrated for every stress condition.',
        'Autocorrelation, missingness, sensor noise, class imbalance and drift are simplified synthetic mechanisms.',
        'The current delay summary is conditional on detection and recurring episodes are simplified to a first-alarm outcome.',
        'Bootstrap intervals describe variation across the supplied seed trajectories, conditional on this generator.'
      ]
    }
  };
}

export function writeRobustnessReport(outputPath = resolve('artifacts/m15-3-6g1e2-4-robustness-report.json')) {
  const report = runRobustnessExperiments();
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && import.meta.url === new URL('file://' + resolve(process.argv[1])).href) {
  const report = writeRobustnessReport();
  console.log(JSON.stringify({ schema: report.schema, strata: report.strata.length, stationaryFalseAlarmStrata: report.stationaryFalseAlarm.length, conditions: report.summary.conditionsTested, promotion: report.summary.candidateStatus }, null, 2));
}
