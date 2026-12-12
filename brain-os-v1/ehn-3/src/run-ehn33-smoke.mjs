import { performance } from 'node:perf_hooks';
import { HybridNeuron } from '../../ehn-1/src/engine.mjs';
import { SignalPreservingNeuron } from './signal-preserving-neuron.mjs';

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);
const N = 4;
const WEIGHTS = [0.25, 0.25, 0.25, 0.25];
const SCALE = 2;
const TICKS = 1200;
const SIGNAL_PERIOD = 30;
const SIGNAL_START = 300;
const SIGNAL_AMPLITUDE = 0.75;

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}
function mean(values) { return values.reduce((sum, value) => sum + value, 0) / values.length; }
function makeInputs(seed, kind) {
  const rng = random(seed);
  return Array.from({ length: TICKS }, (_, tick) => {
    const background = Array.from({ length: N }, () => 0.1 + (rng() - 0.5) * 0.08);
    if (kind === 'correlated-noise' && tick >= 500 && tick < 700) {
      return Array(N).fill(0.8 + (rng() - 0.5) * 0.04);
    }
    if (kind === 'independent-background' && tick >= SIGNAL_START && tick % SIGNAL_PERIOD === SIGNAL_START % SIGNAL_PERIOD) {
      return background.map(() => SIGNAL_AMPLITUDE);
    }
    if (kind === 'single-channel-high' && tick >= 500 && tick < 800) {
      background[0] = 0.95;
    }
    return background;
  });
}
function makeModels(seed) {
  const core = { leak: 0.8, threshold: 1, resetPotential: 0, adaptationDecay: 0.9, adaptationIncrement: 0.05, refractorySteps: 1 };
  const reference = new HybridNeuron(`ehn1-${seed}`, core);
  const candidate = new SignalPreservingNeuron(`ehn33-${seed}`, {
    weights: WEIGHTS, iScale: SCALE, background: 0.1,
    lambdaZ: 0.8, betaT: 0.4, betaC: 0.4, tauG: 0.3,
    etaUp: 0.02, etaDown: 0.08, deltaH: 0.05,
    etaLoad: 0.1, rhoRelease: 0.5, hMax: 0.5,
    neuron: core
  });
  return { reference, candidate };
}
function run(seed, scenario) {
  const inputs = makeInputs(seed, scenario);
  const { reference, candidate } = makeModels(seed);
  let referenceSpikes = 0, candidateSpikes = 0, candidateBgSpikes = 0;
  let candidateSignalSpikes = 0;
  const start = performance.now();
  for (let tick = 0; tick < inputs.length; tick += 1) {
    const values = inputs[tick];
    const aggregate = values.reduce((sum, value, i) => sum + WEIGHTS[i] * value, 0);
    const refSpike = reference.step(SCALE * aggregate);
    const candidateSpike = candidate.step(values);
    if (refSpike) referenceSpikes += 1;
    if (candidateSpike) {
      candidateSpikes += 1;
      if (scenario === 'independent-background' && tick >= SIGNAL_START && tick % SIGNAL_PERIOD === SIGNAL_START % SIGNAL_PERIOD) candidateSignalSpikes += 1;
      else candidateBgSpikes += 1;
    }
  }
  return {
    referenceSpikes, candidateSpikes, candidateBgSpikes, candidateSignalSpikes,
    elapsedMs: performance.now() - start,
    finalBackground: candidate.background,
    finalRecoveryLoad: candidate.recoveryLoad
  };
}

console.log('# EHN-3.3 development smoke experiment (not acceptance validation)');
console.log('Design v0.1 provisional coefficients; 20 development seeds only; no held-out evaluation or parameter tuning.');
console.log('Matched aggregate input to EHN-1 and EHN-3.3; four afferents; normalized weights; fixed EHN-1 dynamics.');
console.log('| Scenario | EHN-1 mean spikes | EHN-3.3 mean spikes | EHN-3.3 background spikes | EHN-3.3 signal-tick spikes | Mean final B | Mean final H |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
for (const scenario of ['independent-background', 'correlated-noise', 'single-channel-high']) {
  const rows = SEEDS.map((seed) => run(seed, scenario));
  console.log(`| ${scenario} | ${mean(rows.map((r) => r.referenceSpikes)).toFixed(2)} | ${mean(rows.map((r) => r.candidateSpikes)).toFixed(2)} | ${mean(rows.map((r) => r.candidateBgSpikes)).toFixed(2)} | ${mean(rows.map((r) => r.candidateSignalSpikes)).toFixed(2)} | ${mean(rows.map((r) => r.finalBackground)).toFixed(3)} | ${mean(rows.map((r) => r.finalRecoveryLoad)).toFixed(3)} |`);
}
console.log('This smoke run checks deterministic execution and exposes diagnostics only. It is not a scientific pass/fail result; formal metrics, frozen parameters and predeclared margins are required before held-out validation.');
