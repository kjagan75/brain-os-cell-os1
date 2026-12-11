import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HybridNeuron, PlasticSynapse, HybridNeuronNetwork } from '../src/engine.mjs';

function tempDb(t) {
  const directory = mkdtempSync(join(tmpdir(), 'ehn-1-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, 'network.sqlite');
}

function makePairNetwork(dbPath = ':memory:') {
  const network = new HybridNeuronNetwork({ dbPath, restore: false });
  network.addNeuron('source');
  network.addNeuron('target');
  network.connect('source', 'target', { weight: 0.1, aPlus: 0.12, aMinus: 0.05, traceDecay: 0.8 });
  return network;
}

test('hybrid neuron integrates input, leaks, fires and resets', () => {
  const neuron = new HybridNeuron('n', { threshold: 1, leak: 0.5, refractorySteps: 0 });
  assert.equal(neuron.step(0.6), false);
  assert.equal(neuron.potential, 0.6);
  assert.equal(neuron.step(0), false);
  assert.equal(neuron.potential, 0.3);
  assert.equal(neuron.step(1), true);
  assert.equal(neuron.potential, 0);
});

test('adaptation and refractory period suppress immediate repeated firing', () => {
  const neuron = new HybridNeuron('n', { threshold: 1, adaptationIncrement: 0.2, adaptationDecay: 0.9, refractorySteps: 1 });
  assert.equal(neuron.step(2), true);
  assert.equal(neuron.step(2), false);
  assert.equal(neuron.step(2), true);
});

test('causal pre-before-post timing potentiates a synapse', () => {
  const synapse = new PlasticSynapse('pre', 'post', { weight: 0.5, traceDecay: 0.8, aPlus: 0.1 });
  synapse.update(true, false);
  const beforePost = synapse.weight;
  synapse.update(false, true);
  assert.ok(synapse.weight > beforePost);
});

test('anti-causal post-before-pre timing depresses a synapse', () => {
  const synapse = new PlasticSynapse('pre', 'post', { weight: 0.5, traceDecay: 0.8, aMinus: 0.1 });
  synapse.update(false, true);
  const beforePre = synapse.weight;
  synapse.update(true, false);
  assert.ok(synapse.weight < beforePre);
});

test('weights and neuron state remain bounded and finite over repeated stimulation', () => {
  const network = makePairNetwork();
  try {
    for (let i = 0; i < 500; i += 1) {
      network.step({ source: i % 2 ? 0 : 2, target: i % 3 ? 0 : 2 });
    }
    const neuronStates = [...network.neurons.values()].map((n) => n.toJSON());
    for (const state of neuronStates) {
      for (const key of ['potential', 'adaptation']) assert.ok(Number.isFinite(state[key]));
    }
    for (const synapse of network.synapses) {
      assert.ok(Number.isFinite(synapse.weight));
      assert.ok(synapse.weight >= synapse.minWeight && synapse.weight <= synapse.maxWeight);
    }
  } finally {
    network.close();
  }
});

test('experience strengthens an association and enables a frozen source-only probe', () => {
  const network = makePairNetwork();
  try {
    const initialWeight = network.synapses[0].weight;
    network.step({ source: 2 }, { learn: false });
    const beforeTraining = network.step({}, { learn: false }).spikes.target;
    assert.equal(beforeTraining, false);
    for (let i = 0; i < 8; i += 1) network.step({}, { learn: false });

    for (let pair = 0; pair < 12; pair += 1) {
      network.step({ source: 2 });
      network.step({ target: 2 });
      for (let idle = 0; idle < 7; idle += 1) network.step({});
    }
    for (let idle = 0; idle < 5; idle += 1) network.step({}, { learn: false });

    assert.ok(network.synapses[0].weight > initialWeight);
    const learnedWeight = network.synapses[0].weight;
    network.step({ source: 2 }, { learn: false });
    const afterTraining = network.step({}, { learn: false }).spikes.target;
    assert.equal(afterTraining, true);
    assert.equal(network.synapses[0].weight, learnedWeight);
  } finally {
    network.close();
  }
});

test('SQLite snapshot restores learned weights and reproduces the association', (t) => {
  const dbPath = tempDb(t);
  const first = makePairNetwork(dbPath);
  for (let pair = 0; pair < 12; pair += 1) {
    first.step({ source: 2 });
    first.step({ target: 2 });
    for (let idle = 0; idle < 7; idle += 1) first.step({});
  }
  for (let idle = 0; idle < 5; idle += 1) first.step({}, { learn: false });
  const savedWeight = first.synapses[0].weight;
  first.close();

  const restored = new HybridNeuronNetwork({ dbPath });
  try {
    assert.equal(restored.neurons.size, 2);
    assert.equal(restored.synapses.length, 1);
    assert.equal(restored.synapses[0].weight, savedWeight);
    restored.step({ source: 2 }, { learn: false });
    assert.equal(restored.step({}, { learn: false }).spikes.target, true);
    assert.ok(restored.summary().experienceEvents > 0);
  } finally {
    restored.close();
  }
});

test('rejects invalid current and duplicate neuron connections', () => {
  const network = makePairNetwork();
  try {
    assert.throws(() => network.step({ source: Number.NaN }), /must be finite/);
    assert.throws(() => network.connect('source', 'target'), /duplicate synapse/);
  } finally {
    network.close();
  }
});
