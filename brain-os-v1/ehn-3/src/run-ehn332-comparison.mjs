import { performance } from 'node:perf_hooks';
import { HybridNeuron } from '../../ehn-1/src/engine.mjs';
import { SignalPreservingNeuron } from './signal-preserving-neuron.mjs';
import { SeparateEvidenceNeuron } from './separate-evidence-neuron.mjs';

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const N = 4;
const WEIGHTS = [0.25, 0.25, 0.25, 0.25];
const SCALE = 2;
const TICKS = 1200;
const CORE = { leak: 0.8, threshold: 1, resetPotential: 0, adaptationDecay: 0.9, adaptationIncrement: 0.05, refractorySteps: 1 };
const VARIANTS = ['EHN-1', 'EHN-3.3-v0.1', 'EHN-3.3.1'];

function rngFor(seed) {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 0x100000000; };
}
function noiseVector(rng, level = 0.04) {
  return Array.from({ length: N }, () => Math.max(0, level + (rng() - 0.5) * 0.025));
}
function makeScenario(name, seed) {
  const rng = rngFor(seed * 7919);
  const frames = Array.from({ length: TICKS }, () => ({ x: noiseVector(rng), event: false, phase: 'background' }));
  const mark = (tick, x, event = false, phase = 'background') => { frames[tick] = { x, event, phase }; };
  if (name === 'single-channel') {
    for (let start = 180; start < 580; start += 40) for (let k = 0; k < 3; k++) mark(start + k, [0.85, 0.04, 0.04, 0.04], k === 0, 'signal');
    for (let t = 700; t < 920; t++) mark(t, [0.55, 0.04, 0.04, 0.04], false, 'persistent-single-channel-noise');
  } else if (name === 'coordinated-vs-common-mode') {
    for (let start = 180; start < 580; start += 50) for (let k = 0; k < 3; k++) mark(start + k, [0.72, 0.68, 0.70, 0.66], k === 0, 'coordinated-signal');
    for (let t = 700; t < 920; t++) mark(t, [0.36, 0.36, 0.36, 0.36], false, 'common-mode-noise');
  } else if (name === 'repeated-pattern-vs-noise') {
    const pattern = [[0.82,0.04,0.04,0.04],[0.04,0.82,0.04,0.04],[0.04,0.04,0.82,0.04],[0.04,0.04,0.04,0.82]];
    for (let start = 180; start < 580; start += 24) for (let k = 0; k < 4; k++) mark(start + k, pattern[k], k === 0, 'ordered-repeated-pattern');
    for (let start = 700; start < 900; start += 12) {
      const channel = Math.floor(rng() * N);
      for (let k = 0; k < 2; k++) {
        const x = [0.04,0.04,0.04,0.04]; x[channel] = 0.82;
        mark(start + k, x, false, 'irregular-burst-noise');
      }
    }
  } else if (name === 'post-stimulation-recovery') {
    for (let t = 300; t < 600; t++) mark(t, [0.9,0.9,0.9,0.9], false, 'sustained-stimulation');
    for (let start = 650; start < 950; start += 20) for (let k = 0; k < 3; k++) mark(start + k, [0.42,0.40,0.41,0.39], k === 0, 'weak-recovery-probe');
  }
  return frames;
}
function makeModel(kind, seed) {
  if (kind === 'EHN-1') {
    const neuron = new HybridNeuron(`ehn1-${seed}`, CORE);
    return { step: (x) => neuron.step(SCALE * x.reduce((s,v)=>s+v/N,0)), metrics: () => null };
  }
  if (kind === 'EHN-3.3-v0.1') {
    const neuron = new SignalPreservingNeuron(`ehn33-${seed}`, {
      weights: WEIGHTS, iScale: SCALE, background: 0.1, lambdaZ: 0.8,
      betaT: 0.4, betaC: 0.4, tauG: 0.3, etaUp: 0.02, etaDown: 0.08,
      deltaH: 0.05, etaLoad: 0.1, rhoRelease: 0.5, hMax: 0.5, neuron: CORE
    });
    return { step: (x) => neuron.step(x), metrics: () => neuron.lastMetrics, state: () => ({ background: neuron.background, recoveryLoad: neuron.recoveryLoad }) };
  }
  const neuron = new SeparateEvidenceNeuron(`ehn331-${seed}`, { weights: WEIGHTS, iScale: SCALE, neuron: CORE });
  return { step: (x) => neuron.step(x), metrics: () => neuron.lastMetrics, state: () => ({ background: neuron.background, recoveryLoad: neuron.recoveryLoad }) };
}
function runOne(kind, scenario, seed) {
  const frames = makeScenario(scenario, seed);
  const model = makeModel(kind, seed);
  let trueEvents = 0, detectedEvents = 0, falsePositiveTicks = 0, negativeTicks = 0, spikes = 0;
  let firstLatencyTotal = 0, latencyCount = 0, recoveryDetected = 0, recoveryEvents = 0;
  const pathway = { single: 0, multi: 0, temporal: 0, common: 0, gate: 0, count: 0 };
  const heapBefore = process.memoryUsage().heapUsed;
  const start = performance.now();
  const spikeByTick = new Array(TICKS).fill(false);
  for (let t = 0; t < TICKS; t++) {
    const f = frames[t];
    const spike = model.step(f.x);
    spikeByTick[t] = spike;
    if (spike) spikes++;
    if (f.event) {
      trueEvents++;
      let found = -1;
      for (let k = 0; k < 3 && t + k < TICKS; k++) if (spikeByTick[t + k]) { found = k; break; }
      // Detection is counted after the full window below.
    }
    if (!f.event && ['background', 'persistent-single-channel-noise', 'common-mode-noise', 'irregular-burst-noise'].includes(f.phase)) {
      negativeTicks++;
      if (spike) falsePositiveTicks++;
    }
    const m = model.metrics();
    if (m) {
      pathway.single += m.singleEvidence; pathway.multi += m.multiEvidence;
      pathway.temporal += m.temporalEvidence; pathway.common += m.commonModeEvidence;
      pathway.gate += m.signalGate; pathway.count++;
    }
  }
  const elapsedMs = performance.now() - start;
  const heapDeltaBytes = process.memoryUsage().heapUsed - heapBefore;
  for (let t = 0; t < TICKS; t++) if (frames[t].event) {
    let found = -1;
    for (let k = 0; k < 3 && t + k < TICKS; k++) if (spikeByTick[t + k]) { found = k; break; }
    if (found >= 0) { detectedEvents++; firstLatencyTotal += found; latencyCount++; }
    if (scenario === 'post-stimulation-recovery') {
      recoveryEvents++;
      if (found >= 0) recoveryDetected++;
    }
  }
  return {
    recall: trueEvents ? detectedEvents / trueEvents : 0,
    falsePositiveRate: negativeTicks ? falsePositiveTicks / negativeTicks : 0,
    meanLatencyTicks: latencyCount ? firstLatencyTotal / latencyCount : null,
    firingRate: spikes / TICKS, elapsedMs, heapDeltaBytes,
    recoveryDetection: scenario === 'post-stimulation-recovery' ? recoveryDetected / Math.max(1,recoveryEvents) : null,
    pathways: pathway.count ? Object.fromEntries(Object.entries(pathway).filter(([k])=>k!=='count').map(([k,v])=>[k,v/pathway.count])) : null,
    finalState: model.state?.() ?? null
  };
}
function mean(xs) { return xs.reduce((a,b)=>a+b,0)/xs.length; }
function sd(xs) { const m=mean(xs); return Math.sqrt(mean(xs.map(x=>(x-m)**2))); }
function summarize(rows, key) {
  const xs=rows.map(r=>r[key]).filter(Number.isFinite);
  return { mean: mean(xs), sd: sd(xs) };
}
const scenarios = ['single-channel','coordinated-vs-common-mode','repeated-pattern-vs-noise','post-stimulation-recovery'];
console.log('# EHN-3.3.2 matched development comparison');
console.log('Development-only: 20 matched seeds; 1,200 ticks/scenario; identical per-seed input frames across model variants.');
console.log('No held-out seeds, tuning, parameter search or acceptance claim. EHN-1 is read-only.');
console.log('\n## Scenario metrics (mean across seeds; SD is reported for key rates)');
console.log('| Scenario | Model | Recall | Recall SD | False-positive tick rate | FP SD | Mean detection latency (ticks) | Firing rate | CPU ms/run | Heap delta bytes (descriptive) | Recovery probe recall |');
console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
const all = {};
for (const scenario of scenarios) for (const kind of VARIANTS) {
  const rows = SEEDS.map(seed => runOne(kind, scenario, seed));
  all[`${scenario}/${kind}`] = rows;
  const r=summarize(rows,'recall'), fp=summarize(rows,'falsePositiveRate');
  const lat=rows.map(x=>x.meanLatencyTicks).filter(Number.isFinite);
  const rec=rows.map(x=>x.recoveryDetection).filter(Number.isFinite);
  console.log(`| ${scenario} | ${kind} | ${r.mean.toFixed(3)} | ${r.sd.toFixed(3)} | ${fp.mean.toFixed(3)} | ${fp.sd.toFixed(3)} | ${(lat.length?mean(lat):0).toFixed(2)} | ${mean(rows.map(x=>x.firingRate)).toFixed(3)} | ${mean(rows.map(x=>x.elapsedMs)).toFixed(3)} | ${Math.round(mean(rows.map(x=>x.heapDeltaBytes)))} | ${rec.length?mean(rec).toFixed(3):'—'} |`);
}
console.log('\n## EHN-3.3.1 pathway diagnostics');
console.log('| Scenario | Single | Multi | Temporal | Common-mode diagnostic | Combined gate |');
console.log('|---|---:|---:|---:|---:|---:|');
for (const scenario of scenarios) {
  const rows=all[`${scenario}/EHN-3.3.1`];
  const p=Object.fromEntries(['single','multi','temporal','common','gate'].map(k=>[k,mean(rows.map(r=>r.pathways[k]))]));
  console.log(`| ${scenario} | ${p.single.toFixed(3)} | ${p.multi.toFixed(3)} | ${p.temporal.toFixed(3)} | ${p.common.toFixed(3)} | ${p.gate.toFixed(3)} |`);
}
console.log('\nInterpretation constraints: common-mode score is diagnostic only; multi-channel participation is not independence; repeated patterns may also occur in noise. Identical input/history cannot reveal semantic meaning. Heap deltas are noisy process-level observations, not allocation measurements. This is a development comparison, not scientific acceptance or a held-out result.');
