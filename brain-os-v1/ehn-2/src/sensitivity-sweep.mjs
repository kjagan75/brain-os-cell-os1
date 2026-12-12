import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { HybridNeuron, PlasticSynapse } from '../../ehn-1/src/engine.mjs';

const DEFAULTS = Object.freeze({
  leak: 0.8, threshold: 1, adaptationDecay: 0.9,
  adaptationIncrement: 0.05, refractorySteps: 1,
  aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8
});
const GRID = Object.freeze([
  ['leak', [0.5, 0.8, 0.95]],
  ['threshold', [0.5, 1, 1.5]],
  ['adaptationDecay', [0.5, 0.9, 0.98]],
  ['adaptationIncrement', [0.01, 0.05, 0.2]],
  ['refractorySteps', [0, 1, 4]],
  ['aPlus', [0.02, 0.12, 0.3]],
  ['aMinus', [0.01, 0.05, 0.2]],
  ['traceDecay', [0.2, 0.8, 0.98]],
  ['eventInterval', [1, 4, 12]],
  ['inputAmplitude', [0.25, 1, 2]]
]);
const STEPS = 2400;
const INPUT_MAX = 2;
const POTENTIAL_ABS_BOUND = Math.max(INPUT_MAX / (1 - 0.95), (0.2 / (1 - 0.98)) / (1 - 0.95));

function runNeuronCase(parameter, value) {
  const options = { ...DEFAULTS };
  let eventInterval = 4;
  let inputAmplitude = 1;
  if (parameter === 'eventInterval') eventInterval = value;
  else if (parameter === 'inputAmplitude') inputAmplitude = value;
  else options[parameter] = value;

  const neuron = new HybridNeuron('sweep-neuron', options);
  const synapse = new PlasticSynapse('pre', 'post', {
    weight: 0.1, aPlus: options.aPlus, aMinus: options.aMinus,
    traceDecay: options.traceDecay
  });
  let spikes = 0, potentialSum = 0, adaptationSum = 0;
  let maxAbsPotential = 0, maxAdaptation = 0;
  let saturated = 0, traceSum = 0, maxTrace = 0, weightSum = 0, maxWeight = -Infinity, minWeight = Infinity;

  for (let t = 0; t < STEPS; t += 1) {
    // Deterministic bounded pulse train; no hidden state or random seed.
    const pulse = t % eventInterval === 0;
    const input = pulse ? inputAmplitude : 0;
    const fired = neuron.step(input);
    if (fired) spikes += 1;
    potentialSum += neuron.potential;
    adaptationSum += neuron.adaptation;
    maxAbsPotential = Math.max(maxAbsPotential, Math.abs(neuron.potential));
    maxAdaptation = Math.max(maxAdaptation, neuron.adaptation);

    const pre = t % eventInterval === 0;
    const post = (t + Math.max(1, Math.floor(eventInterval / 2))) % eventInterval === 0;
    synapse.update(pre, post);
    if (synapse.weight === synapse.minWeight || synapse.weight === synapse.maxWeight) saturated += 1;
    weightSum += synapse.weight;
    maxWeight = Math.max(maxWeight, synapse.weight);
    minWeight = Math.min(minWeight, synapse.weight);
    traceSum += synapse.preTrace + synapse.postTrace;
    maxTrace = Math.max(maxTrace, synapse.preTrace, synapse.postTrace);
  }

  return {
    parameter, value, spikeRate: spikes / STEPS, spikes,
    meanPotential: potentialSum / STEPS, maxAbsPotential,
    meanAdaptation: adaptationSum / STEPS, maxAdaptation,
    meanWeight: weightSum / STEPS, minWeight, maxWeight, finalWeight: synapse.weight, saturationFraction: saturated / STEPS,
    meanTraceMass: traceSum / STEPS, maxTrace
  };
}

function resourceProbe(size) {
  const before = process.memoryUsage().heapUsed;
  const neurons = Array.from({ length: size }, (_, i) =>
    new HybridNeuron(`n${i}`, { ...DEFAULTS }));
  const synapses = Array.from({ length: size }, (_, i) =>
    new PlasticSynapse(`n${i}`, `n${(i + 1) % size}`));
  const start = process.hrtime.bigint();
  const ticks = 1200;
  for (let t = 0; t < ticks; t += 1) {
    for (let i = 0; i < size; i += 1) {
      const spike = neurons[i].step((t + i) % 17 === 0 ? 1 : 0);
      synapses[i].update(spike, neurons[(i + 1) % size].potential > 0.5);
    }
  }
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  const heapDeltaBytes = process.memoryUsage().heapUsed - before;
  return { units: size, ticks, elapsedMs: Number(elapsedMs.toFixed(3)), heapDeltaBytes };
}

export function runSensitivitySweep() {
  const rows = GRID.flatMap(([parameter, values]) =>
    values.map((value) => runNeuronCase(parameter, value)));
  const resources = [10, 100, 500].map(resourceProbe);
  const failures = rows.filter((r) =>
    !Number.isFinite(r.spikeRate) || !Number.isFinite(r.maxAbsPotential) ||
    !Number.isFinite(r.maxAdaptation) || !Number.isFinite(r.finalWeight) ||
    r.finalWeight < 0 || r.finalWeight > 2 ||
    r.maxAbsPotential > POTENTIAL_ABS_BOUND + 1e-9
  );
  return {
    metadata: {
      stepsPerCase: STEPS, cases: rows.length, inputEnvelope: [0, INPUT_MAX],
      initialPotential: 0, initialAdaptation: 0, potentialAbsBound: POTENTIAL_ABS_BOUND,
      defaultParameters: DEFAULTS,
      note: 'Positive bounded pulse inputs; reset potential 0; no universal stability claim.'
    },
    rows, resources, failures
  };
}

export function renderSensitivityReport(result) {
  const lines = [
    '# EHN-2 Parameter Sensitivity and Operating Envelope',
    '',
    'Status: deterministic component-level sweep; descriptive resource probe.',
    '',
    '## Method',
    '',
    `- ${result.metadata.cases} one-factor scenarios; ${result.metadata.stepsPerCase} steps each.`,
    `- Input envelope: [${result.metadata.inputEnvelope.join(', ')}]; initial potential/adaptation are zero; reset potential is zero.`,
    '- Each row changes one parameter from the documented nominal defaults. Event interval and input amplitude are external stimulus controls.',
    '- Pulse schedule is deterministic. Synaptic timing uses a fixed phase-offset pulse train.',
    '- Resource probes use in-memory neuron/synapse objects, not SQLite or the event-logging network wrapper.',
    '- Heap delta and elapsed time are environment-sensitive observations, not pass/fail thresholds.',
    '',
    '## Parameter results',
    '',
    '| Parameter | Value | Spike rate | Mean V | Max absolute V | Mean adaptation | Max adaptation | Mean weight | Min weight | Max weight | Final weight | Saturation fraction | Mean trace mass | Max trace |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.rows) {
    lines.push(`| ${r.parameter} | ${r.value} | ${r.spikeRate.toFixed(4)} | ${r.meanPotential.toFixed(4)} | ${r.maxAbsPotential.toFixed(4)} | ${r.meanAdaptation.toFixed(4)} | ${r.maxAdaptation.toFixed(4)} | ${r.meanWeight.toFixed(4)} | ${r.minWeight.toFixed(4)} | ${r.maxWeight.toFixed(4)} | ${r.finalWeight.toFixed(4)} | ${r.saturationFraction.toFixed(4)} | ${r.meanTraceMass.toFixed(4)} | ${r.maxTrace.toFixed(4)} |`);
  }
  lines.push('', '## Resource probe', '', '| Units (neurons + synapses) | Ticks | Elapsed ms | Heap delta bytes |', '|---:|---:|---:|---:|');
  for (const r of result.resources) lines.push(`| ${r.units} | ${r.ticks} | ${r.elapsedMs} | ${r.heapDeltaBytes} |`);
  lines.push(
    '', '## Interpretation and limits', '',
    '- For this sweep, the positive membrane bound is 2/(1−0.95)=40. Adaptation is nonnegative and bounded by 0.2/(1−0.98)=10 for the tested parameter maxima, giving a conservative negative bound of −10/(1−0.95)=−200. Therefore the tested absolute-potential envelope is bounded by 200 for the stated initial conditions and reset potential. These are bounds for this declared envelope, not arbitrary inputs.',
    '- Adaptation is expected to remain finite for the tested decay/increment values and finite run length. Reported maxima are empirical, not a proof for every initial state.',
    '- Weight clipping is an implementation invariant; saturation fraction indicates how often the synapse sat at either configured bound at the end of an update.',
    '- A low spike rate may mean the chosen stimulus is subthreshold; it is not automatically a defect. A high spike rate is not automatically useful coding.',
    '- This sweep does not establish learning quality, biological realism, universal stability, causal understanding, or superiority over simpler neuron models.',
    '- Resource figures are rough local runtime/heap observations and should be compared only on the same runtime and machine.',
    '', `Automated envelope/invariant failures: **${result.failures.length}**.`,
    ''
  );
  return lines.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runSensitivitySweep();
  if (result.failures.length) {
    console.error(JSON.stringify(result.failures, null, 2));
    process.exitCode = 1;
  }
  const report = renderSensitivityReport(result);
  if (process.argv.includes('--write')) {
    const target = resolve(dirname(fileURLToPath(import.meta.url)), '../docs/SENSITIVITY-RESULTS.md');
    writeFileSync(target, report);
    console.log(`Wrote ${target}`);
  } else {
    console.log(report);
  }
}
