import test from 'node:test';
import assert from 'node:assert/strict';
import { HomeostaticThresholdNeuron } from '../src/homeostatic-neuron.mjs';

test('adaptive threshold remains within declared bounds', () => {
  const neuron = new HomeostaticThresholdNeuron('homeo', {
    gain: 8, minThreshold: 0.5, maxThreshold: 2,
    targetRate: 0.1, rateDecay: 0.9,
    neuron: { adaptationIncrement: 0, refractorySteps: 0 }
  });
  for (let i = 0; i < 500; i += 1) neuron.step(3);
  assert.ok(neuron.threshold >= 0.5 && neuron.threshold <= 2);
  assert.ok(neuron.rateEstimate >= 0 && neuron.rateEstimate <= 1);
});

test('high firing raises threshold and low firing lowers it', () => {
  const neuron = new HomeostaticThresholdNeuron('homeo', {
    gain: 4, minThreshold: 0.5, maxThreshold: 3,
    targetRate: 0.1, rateDecay: 0.9,
    neuron: { adaptationIncrement: 0, refractorySteps: 0 }
  });
  const initial = neuron.threshold;
  for (let i = 0; i < 100; i += 1) neuron.step(4);
  assert.ok(neuron.threshold > initial);

  const high = neuron.threshold;
  for (let i = 0; i < 100; i += 1) neuron.step(0);
  assert.ok(neuron.threshold < high);
});

test('gain zero is a fixed-threshold ablation', () => {
  const neuron = new HomeostaticThresholdNeuron('ablation', {
    gain: 0, baseThreshold: 1.2,
    neuron: { adaptationIncrement: 0, refractorySteps: 0 }
  });
  for (let i = 0; i < 100; i += 1) neuron.step(i % 3 === 0 ? 2 : 0);
  assert.equal(neuron.threshold, 1.2);
});

test('serialised state includes threshold and rate controller state', () => {
  const neuron = new HomeostaticThresholdNeuron('persist', {
    neuron: { adaptationIncrement: 0 }
  });
  for (let i = 0; i < 20; i += 1) neuron.step(2);
  const state = neuron.toJSON();
  assert.equal(state.rule, 'ehn-3.1-homeostatic-threshold-v1');
  assert.equal(state.neuron.id, 'persist');
  assert.equal(state.threshold, neuron.threshold);
  assert.equal(state.rateEstimate, neuron.rateEstimate);
});

test('rejects invalid rate and threshold parameters', () => {
  assert.throws(() => new HomeostaticThresholdNeuron('bad', { targetRate: 1 }));
  assert.throws(() => new HomeostaticThresholdNeuron('bad', { minThreshold: 2 }));
  assert.throws(() => new HomeostaticThresholdNeuron('bad', { rateDecay: 1 }));
});
