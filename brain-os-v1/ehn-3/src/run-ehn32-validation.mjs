import { performance } from 'node:perf_hooks';
import { HybridNeuron } from '../../ehn-1/src/engine.mjs';
import { HomeostaticThresholdNeuron } from './homeostatic-neuron.mjs';

const DEV_SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const HELDOUT_SEEDS = Array.from({ length: 30 }, (_, i) => 1001 + i);
const VARIANTS = ['EHN-1', 'LIF', 'EHN-3.1'];
const CONFIG = Object.freeze({
  warmupTicks: 300,
  signalCount: 30,
  signalSpacing: 12,
  signalAmplitude: 1.4,
  background: 0.2,
  noiseAmplitude: 0.08,
  highActivityTicks: 300,
  recoverySignalCount: 20,
  recoverySpacing: 12,
  detectionWindow: 3
});

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function modelFor(variant, seed) {
  const neuronOptions = {
    leak: 0.8, threshold: 1, resetPotential: 0,
    adaptationDecay: 0.9, adaptationIncrement: 0.05,
    refractorySteps: 1
  };
  if (variant === 'EHN-1') {
    const n = new HybridNeuron(`ehn1-${seed}`, neuronOptions);
    return { step: (x) => n.step(x), threshold: () => n.threshold };
  }
  if (variant === 'LIF') {
    const n = new HybridNeuron(`lif-${seed}`, { ...neuronOptions, adaptationIncrement: 0 });
    return { step: (x) => n.step(x), threshold: () => n.threshold };
  }
  const n = new HomeostaticThresholdNeuron(`ehn31-${seed}`, {
    baseThreshold: 1, targetRate: 0.1, rateDecay: 0.99, gain: 5,
    minThreshold: 0.5, maxThreshold: 4, neuron: neuronOptions
  });
  return { step: (x) => n.step(x), threshold: () => n.threshold };
}

function makeBackground(seed, count) {
  const rng = random(seed);
  return Array.from({ length: count }, () =>
    CONFIG.background + (rng() - 0.5) * CONFIG.noiseAmplitude
  );
}

function runSignalTask(variant, seed) {
  const noise = makeBackground(seed * 17 + 3, CONFIG.warmupTicks + CONFIG.signalCount * CONFIG.signalSpacing + 4);
  const model = modelFor(variant, seed);
  const signalTicks = new Set(Array.from({ length: CONFIG.signalCount }, (_, i) =>
    CONFIG.warmupTicks + 2 + i * CONFIG.signalSpacing
  ));
  const eventTicks = new Set();
  for (const tick of signalTicks) {
    for (let offset = 0; offset < CONFIG.detectionWindow; offset += 1) eventTicks.add(tick + offset);
  }
  let hits = 0, falseSpikes = 0, totalSpikes = 0;
  const totalTicks = noise.length;
  for (let tick = 0; tick < totalTicks; tick += 1) {
    const input = noise[tick] + (signalTicks.has(tick) ? CONFIG.signalAmplitude : 0);
    const spike = model.step(input);
    if (spike) {
      totalSpikes += 1;
      if (eventTicks.has(tick)) hits += 1;
      else falseSpikes += 1;
    }
  }
  return {
    detectionRate: hits / CONFIG.signalCount,
    falsePositiveRate: falseSpikes / (totalTicks - eventTicks.size),
    firingRate: totalSpikes / totalTicks
  };
}

function runRecoveryTask(variant, seed) {
  const model = modelFor(variant, seed + 50000);
  const rng = random(seed * 31 + 9);
  for (let tick = 0; tick < CONFIG.highActivityTicks; tick += 1) {
    model.step(1.8 + (rng() - 0.5) * CONFIG.noiseAmplitude);
  }
  let firstHit = null, hits = 0, falseSpikes = 0;
  const totalTicks = CONFIG.recoverySignalCount * CONFIG.recoverySpacing + 4;
  const signalTicks = new Set(Array.from({ length: CONFIG.recoverySignalCount }, (_, i) => 2 + i * CONFIG.recoverySpacing));
  const eventTicks = new Set();
  for (const tick of signalTicks) for (let j = 0; j < CONFIG.detectionWindow; j += 1) eventTicks.add(tick + j);
  for (let tick = 0; tick < totalTicks; tick += 1) {
    const background = CONFIG.background + (rng() - 0.5) * CONFIG.noiseAmplitude;
    const spike = model.step(background + (signalTicks.has(tick) ? CONFIG.signalAmplitude : 0));
    if (spike && eventTicks.has(tick)) {
      hits += 1;
      if (firstHit === null) firstHit = Math.floor((tick - 2) / CONFIG.recoverySpacing);
    } else if (spike) falseSpikes += 1;
  }
  return {
    recoveryDetectionRate: hits / CONFIG.recoverySignalCount,
    recoveryDelaySignals: firstHit === null ? CONFIG.recoverySignalCount : firstHit,
    recoveryFalseSpikes: falseSpikes
  };
}

function mean(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}
function interval(values) {
  const avg = mean(values);
  const variance = values.reduce((s, x) => s + (x - avg) ** 2, 0) / Math.max(1, values.length - 1);
  const half = 1.96 * Math.sqrt(variance / values.length);
  return [Math.max(0, avg - half), Math.min(1, avg + half)];
}
function fmt(x) { return x.toFixed(3); }

function evaluate(split, seeds) {
  const rows = [];
  for (const variant of VARIANTS) {
    const started = performance.now();
    const heapBefore = process.memoryUsage().heapUsed;
    const signal = seeds.map((seed) => runSignalTask(variant, seed));
    const recovery = seeds.map((seed) => runRecoveryTask(variant, seed));
    const elapsedMs = performance.now() - started;
    const heapDeltaBytes = process.memoryUsage().heapUsed - heapBefore;
    const detection = signal.map((x) => x.detectionRate);
    const falsePositive = signal.map((x) => x.falsePositiveRate);
    const recoveryDetection = recovery.map((x) => x.recoveryDetectionRate);
    const delays = recovery.map((x) => x.recoveryDelaySignals);
    const firing = signal.map((x) => x.firingRate);
    rows.push({
      split, variant, n: seeds.length,
      detection: mean(detection), detectionCI: interval(detection),
      falsePositive: mean(falsePositive), falsePositiveCI: interval(falsePositive),
      recoveryDetection: mean(recoveryDetection),
      recoveryDelaySignals: mean(delays),
      firingRate: mean(firing), elapsedMs, heapDeltaBytes
    });
  }
  return rows;
}

const dev = evaluate('development', DEV_SEEDS);
const heldout = evaluate('held-out', HELDOUT_SEEDS);
console.log('# EHN-3.2 Signal-Preserving Homeostasis Validation');
console.log('Protocol v1; fixed parameters; matched deterministic input streams; no held-out tuning.');
console.log(`Development seeds: ${DEV_SEEDS.length}; held-out seeds: ${HELDOUT_SEEDS.length}; variants: ${VARIANTS.join(', ')}.`);
console.log(`Signal protocol: ${CONFIG.warmupTicks} background ticks, ${CONFIG.signalCount} pulses, ${CONFIG.signalAmplitude} pulse amplitude, ${CONFIG.detectionWindow}-tick detection window.`);
console.log(`Recovery protocol: ${CONFIG.highActivityTicks} high-input ticks, then ${CONFIG.recoverySignalCount} low-background probes.`);
console.log('| Split | Model | Detection (95% CI) | False positives (95% CI) | Post-high detection | Recovery delay (signals) | Firing rate | CPU ms | Heap delta bytes* |');
console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|');
for (const r of [...dev, ...heldout]) {
  console.log(`| ${r.split} | ${r.variant} | ${fmt(r.detection)} [${fmt(r.detectionCI[0])}, ${fmt(r.detectionCI[1])}] | ${fmt(r.falsePositive)} [${fmt(r.falsePositiveCI[0])}, ${fmt(r.falsePositiveCI[1])}] | ${fmt(r.recoveryDetection)} | ${fmt(r.recoveryDelaySignals)} | ${fmt(r.firingRate)} | ${r.elapsedMs.toFixed(2)} | ${r.heapDeltaBytes} |`);
}
console.log('\n*Heap delta is a noisy process-level descriptive measurement, not a per-model allocation benchmark. CPU time is also descriptive and environment-dependent.');
console.log('Confidence intervals are normal-approximation 95% intervals across seed-level rates; they are descriptive, not a substitute for a preregistered inferential analysis.');
console.log('Acceptance is not automatic: compare held-out detection, false-positive rate and recovery against both references. Lower firing alone is not success.');
