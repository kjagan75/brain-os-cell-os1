import { HybridNeuron } from '../../ehn-1/src/engine.mjs';
import { HomeostaticThresholdNeuron } from './homeostatic-neuron.mjs';

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function inputFor(scenario, tick, noise) {
  const level = scenario === 'low' ? 0.35
    : scenario === 'nominal' ? 0.9
    : scenario === 'high' ? 1.8
    : scenario === 'low-to-high' ? (tick < 500 ? 0.35 : 1.8)
    : (tick < 500 ? 1.8 : 0.35);
  return Math.max(0, level + (noise() - 0.5) * 0.08);
}

function makeModel(kind, seed) {
  const options = { leak: 0.8, threshold: 1, resetPotential: 0, adaptationDecay: 0.9, adaptationIncrement: 0.05, refractorySteps: 1 };
  if (kind === 'EHN-1') {
    const model = new HybridNeuron(`ehn1-${seed}`, options);
    return { step: (input) => model.step(input), threshold: () => model.threshold };
  }
  if (kind === 'LIF') {
    const model = new HybridNeuron(`lif-${seed}`, { ...options, adaptationIncrement: 0 });
    return { step: (input) => model.step(input), threshold: () => model.threshold };
  }
  const model = new HomeostaticThresholdNeuron(`ehn3-${seed}`, {
    baseThreshold: 1, targetRate: 0.1, rateDecay: 0.99, gain: 5,
    minThreshold: 0.5, maxThreshold: 4, neuron: options
  });
  return { step: (input) => model.step(input), threshold: () => model.threshold };
}

const scenarios = ['low', 'nominal', 'high', 'low-to-high', 'high-to-low'];
const variants = ['EHN-1', 'LIF', 'EHN-3.1'];
const rows = [];
for (const scenario of scenarios) {
  for (const variant of variants) {
    const rates = [];
    const postShiftRates = [];
    const thresholds = [];
    for (let seed = 1; seed <= 20; seed += 1) {
      const noise = random(seed * 7919);
      const model = makeModel(variant, seed);
      let spikes = 0;
      let postSpikes = 0;
      let thresholdTotal = 0;
      for (let tick = 0; tick < 1000; tick += 1) {
        const spiked = model.step(inputFor(scenario, tick, noise));
        if (spiked) spikes += 1;
        if (tick >= 500) {
          if (spiked) postSpikes += 1;
          thresholdTotal += model.threshold();
        }
      }
      rates.push(spikes / 1000);
      postShiftRates.push(postSpikes / 500);
      thresholds.push(thresholdTotal / 500);
    }
    const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
    rows.push({ scenario, variant, meanRate: mean(rates), postHalfRate: mean(postShiftRates), meanThreshold: variant === 'EHN-3.1' ? mean(thresholds) : 1 });
  }
}
console.log('# EHN-3.1 preliminary deterministic firing-rate sweep');
console.log('20 seeds/model/scenario; 1,000 ticks/seed; same seeded input sequence across variants.');
console.log('| Scenario | Model | Mean firing rate | Second-half rate | Mean threshold |');
console.log('|---|---|---:|---:|---:|');
for (const row of rows) console.log(`| ${row.scenario} | ${row.variant} | ${row.meanRate.toFixed(4)} | ${row.postHalfRate.toFixed(4)} | ${row.meanThreshold.toFixed(4)} |`);
console.log('\nPreliminary benchmark only: signal detection, confidence intervals, threshold-bound occupancy and resource measurements are not yet included.');
