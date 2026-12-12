import test from 'node:test';
import assert from 'node:assert/strict';
import { HybridNeuron, PlasticSynapse, HybridNeuronNetwork } from '../../ehn-1/src/engine.mjs';

test('subthreshold membrane and adaptation follow the stated recurrence exactly', () => {
  const neuron = new HybridNeuron('n', {
    leak: 0.5, threshold: 10, potential: 0.4,
    adaptation: 0.1, adaptationDecay: 0.5, adaptationIncrement: 0.2,
    refractorySteps: 0
  });
  assert.equal(neuron.step(0.3), false);
  assert.ok(Math.abs(neuron.potential - 0.4) < 1e-12);
  assert.ok(Math.abs(neuron.adaptation - 0.05) < 1e-12);
});

test('spike resets potential and adds adaptation using the post-spike recurrence', () => {
  const neuron = new HybridNeuron('n', {
    leak: 0.8, threshold: 1, adaptation: 0.2,
    adaptationDecay: 0.5, adaptationIncrement: 0.1,
    refractorySteps: 0
  });
  assert.equal(neuron.step(2), true);
  assert.equal(neuron.potential, 0);
  assert.ok(Math.abs(neuron.adaptation - 0.2) < 1e-12);
});

test('refractorySteps suppress exactly the configured number of subsequent updates', () => {
  const neuron = new HybridNeuron('n', {
    threshold: 1, adaptationDecay: 0.5, adaptationIncrement: 0,
    refractorySteps: 2
  });
  assert.equal(neuron.step(2), true);
  assert.equal(neuron.refractoryRemaining, 2);
  assert.equal(neuron.step(2), false);
  assert.equal(neuron.refractoryRemaining, 1);
  assert.equal(neuron.step(2), false);
  assert.equal(neuron.refractoryRemaining, 0);
  assert.equal(neuron.step(2), true);
});

test('bounded input yields bounded membrane state for a declared subthreshold envelope', () => {
  const leak = 0.8;
  const inputBound = 0.25;
  const theoreticalBound = inputBound / (1 - leak);
  const neuron = new HybridNeuron('n', {
    leak, threshold: 100, adaptation: 0, adaptationDecay: 0.9,
    adaptationIncrement: 0, refractorySteps: 0
  });
  for (let i = 0; i < 10000; i += 1) {
    const input = i % 2 === 0 ? inputBound : -inputBound;
    neuron.step(input);
    assert.ok(Number.isFinite(neuron.potential));
    assert.ok(Math.abs(neuron.potential) <= theoreticalBound + 1e-12);
  }
});

test('pre-before-post STDP potentiates by the decayed presynaptic trace', () => {
  const synapse = new PlasticSynapse('pre', 'post', {
    weight: 0.5, aPlus: 0.1, aMinus: 0.05, traceDecay: 0.8
  });
  synapse.update(true, false);
  synapse.update(false, true);
  assert.ok(Math.abs(synapse.weight - 0.58) < 1e-12);
});

test('post-before-pre STDP depresses by the decayed postsynaptic trace', () => {
  const synapse = new PlasticSynapse('pre', 'post', {
    weight: 0.5, aPlus: 0.1, aMinus: 0.05, traceDecay: 0.8
  });
  synapse.update(false, true);
  synapse.update(true, false);
  assert.ok(Math.abs(synapse.weight - 0.46) < 1e-12);
});

test('coincident pre/post events follow the implementation ordering and potentiate', () => {
  const synapse = new PlasticSynapse('pre', 'post', {
    weight: 0.5, aPlus: 0.1, aMinus: 0.05, traceDecay: 0.8
  });
  synapse.update(true, true);
  assert.ok(Math.abs(synapse.weight - 0.6) < 1e-12);
  assert.equal(synapse.preTrace, 1);
  assert.equal(synapse.postTrace, 1);
});

test('weight clipping enforces both configured bounds', () => {
  const upper = new PlasticSynapse('pre', 'post', {
    weight: 0.9, minWeight: 0, maxWeight: 1,
    aPlus: 1, aMinus: 0, traceDecay: 0.9
  });
  for (let i = 0; i < 100; i += 1) upper.update(true, true);
  assert.equal(upper.weight, 1);

  const lower = new PlasticSynapse('pre', 'post', {
    weight: 0.1, minWeight: 0, maxWeight: 1,
    aPlus: 0, aMinus: 1, traceDecay: 0.9
  });
  for (let i = 0; i < 100; i += 1) {
    lower.update(false, true);
    lower.update(true, false);
  }
  assert.equal(lower.weight, 0);
});

test('learning-disabled network steps preserve synaptic weights and traces', () => {
  const network = new HybridNeuronNetwork({ restore: false });
  try {
    network.addNeuron('pre');
    network.addNeuron('post');
    const synapse = network.connect('pre', 'post', {
      weight: 0.4, preTrace: 0.3, postTrace: 0.6
    });
    const before = synapse.toJSON();
    for (let i = 0; i < 20; i += 1) {
      network.step({ pre: i % 2 ? 0 : 2, post: i % 3 ? 0 : 2 }, { learn: false });
    }
    assert.deepEqual(synapse.toJSON(), before);
  } finally {
    network.close();
  }
});

test('network transmits a previous-step spike with one-step delay', () => {
  const network = new HybridNeuronNetwork({ restore: false });
  try {
    network.addNeuron('source', { threshold: 1, refractorySteps: 0 });
    network.addNeuron('target', { threshold: 0.5, refractorySteps: 0 });
    network.connect('source', 'target', {
      weight: 0.6, minWeight: 0, maxWeight: 1
    });
    const first = network.step({ source: 2 }, { learn: false });
    assert.equal(first.spikes.source, true);
    assert.equal(first.spikes.target, false);
    const second = network.step({}, { learn: false });
    assert.equal(second.spikes.target, true);
  } finally {
    network.close();
  }
});
