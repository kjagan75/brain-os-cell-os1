import { HybridNeuronNetwork } from '../../ehn-1/src/engine.mjs';
import { BalancedNeutralHybridNeuronNetwork } from './candidate-network.mjs';

const SEEDS = 20;
const STEPS = 2000;
const VARIANTS = ['static', 'baseline', 'balanced-neutral-candidate'];

function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createNetwork(variant) {
  const network = variant === 'balanced-neutral-candidate'
    ? new BalancedNeutralHybridNeuronNetwork({ dbPath: ':memory:', restore: false })
    : new HybridNeuronNetwork({ dbPath: ':memory:', restore: false });
  const neuronOptions = { threshold: 0.5, adaptationIncrement: 0, refractorySteps: 0 };
  network.addNeuron('A', neuronOptions);
  network.addNeuron('B', neuronOptions);
  network.addNeuron('target', neuronOptions);
  network.connect('A', 'target', { weight: 0.1 });
  network.connect('B', 'target', { weight: 0.1 });
  return network;
}

function resetProbeState(network) {
  for (const neuron of network.neurons.values()) {
    neuron.potential = 0;
    neuron.adaptation = 0;
    neuron.refractoryRemaining = 0;
  }
  network.lastSpikes = Object.fromEntries([...network.neurons.keys()].map((id) => [id, false]));
}

function probe(network, sourceId) {
  resetProbeState(network);
  network.step({ [sourceId]: 1 }, { learn: false });
  const result = network.step({}, { learn: false });
  return result.spikes.target;
}

function runOne(variant, seed) {
  const network = createNetwork(variant);
  const random = seededRandom(seed + 7919);
  const offset = seed % 40;
  try {
    for (let t = 0; t < STEPS; t += 1) {
      const a = (t - offset) % 40 === 0;
      const b = random() < 0.05;
      const teacher = (t - offset - 1) % 40 === 0;
      network.step({ A: a ? 1 : 0, B: b ? 1 : 0, target: teacher ? 1 : 0 }, {
        learn: variant !== 'static'
      });
    }
    const weightA = network.synapses.find((s) => s.preId === 'A').weight;
    const weightB = network.synapses.find((s) => s.preId === 'B').weight;
    const responseA = probe(network, 'A');
    const responseB = probe(network, 'B');
    return { variant, seed, weightA, weightB, margin: weightA - weightB, responseA, responseB };
  } finally {
    network.close();
  }
}

export function runCandidateNetworkE2E() {
  const runs = [];
  for (const variant of VARIANTS) {
    for (let seed = 1; seed <= SEEDS; seed += 1) runs.push(runOne(variant, seed));
  }
  const groups = VARIANTS.map((variant) => {
    const rows = runs.filter((r) => r.variant === variant);
    const mean = (key) => rows.reduce((sum, r) => sum + r[key], 0) / rows.length;
    return {
      variant, seeds: rows.length,
      meanRelevantWeight: mean('weightA'),
      meanDistractorWeight: mean('weightB'),
      meanMargin: mean('margin'),
      relevantResponseRate: rows.filter((r) => r.responseA).length / rows.length,
      distractorResponseRate: rows.filter((r) => r.responseB).length / rows.length
    };
  });
  const failures = runs.filter((r) =>
    !Number.isFinite(r.margin) || r.weightA < 0 || r.weightA > 2 ||
    r.weightB < 0 || r.weightB > 2
  );
  return { metadata: { seeds: SEEDS, steps: STEPS }, runs, groups, failures };
}

export function renderCandidateNetworkReport(result) {
  const lines = [
    '# EHN-2 Candidate Network End-to-End Association Task',
    '',
    'Status: small network-level task using EHN-1 neuron dynamics and the optional EHN-2 candidate synapse.',
    '',
    `- ${result.metadata.seeds} seeds; ${result.metadata.steps} training ticks per seed and variant.`,
    '- Inputs A and B are separate input neurons; target is a third neuron.',
    '- A fires periodically and receives a target teaching pulse one step later; B fires independently at 5% per tick.',
    '- During inference, learning is disabled and the network is probed with A and B separately; target spike is the readout.',
    '- Static control, unchanged EHN-1 network and balanced-neutral EHN-2 network are compared.',
    '',
    '| Variant | Seeds | Mean A weight | Mean B weight | Mean margin | A response rate | B response rate |',
    '|---|---:|---:|---:|---:|---:|---:|'
  ];
  for (const r of result.groups) {
    lines.push(`| ${r.variant} | ${r.seeds} | ${r.meanRelevantWeight.toFixed(4)} | ${r.meanDistractorWeight.toFixed(4)} | ${r.meanMargin.toFixed(4)} | ${(r.relevantResponseRate * 100).toFixed(1)}% | ${(r.distractorResponseRate * 100).toFixed(1)}% |`);
  }
  lines.push(
    '', '## Interpretation boundary', '',
    '- This is a controlled synthetic network task with supervised target pulses, not autonomous task discovery.',
    '- The candidate network reuses EHN-1 neuron dynamics and event logging; only the synapse rule differs.',
    '- Candidate snapshots carry an explicit synapse-rule identifier and are not interchangeable with EHN-1 snapshots.',
    '- No general AGI, biological realism or broad continual-learning claim follows from this task.'
  );
  return lines.join('\n') + '\n';
}
