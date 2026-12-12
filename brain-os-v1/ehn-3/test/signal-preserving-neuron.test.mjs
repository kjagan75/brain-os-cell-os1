import test from 'node:test';
import assert from 'node:assert/strict';
import { SignalPreservingNeuron } from '../src/signal-preserving-neuron.mjs';

const neuronOptions = { leak: 0.8, threshold: 1, resetPotential: 0, adaptationDecay: 0.9, adaptationIncrement: 0.05, refractorySteps: 1 };

test('normalizes fixed input weights and bounds evidence and state', () => {
  const neuron = new SignalPreservingNeuron('bounds', { weights: [2, 2, 4], neuron: neuronOptions });
  assert.deepEqual(neuron.weights, [0.25, 0.25, 0.5]);
  for (let tick = 0; tick < 500; tick += 1) {
    neuron.step([tick % 2, 0.4, 0.8]);
    const m = neuron.lastMetrics;
    assert.ok(m.signalGate >= 0 && m.signalGate <= 1);
    assert.ok(neuron.background >= 0 && neuron.background <= 1);
    assert.ok(neuron.recoveryLoad >= 0 && neuron.recoveryLoad <= neuron.parameters.hMax);
    assert.ok(neuron.traces.every((value) => value >= 0 && value <= 1));
  }
});

test('single-input neuron has no cross-input corroboration', () => {
  const neuron = new SignalPreservingNeuron('single', { weights: [1], neuron: neuronOptions });
  neuron.step([1]);
  assert.equal(neuron.lastMetrics.corroboration, 0);
});

test('background estimate adapts when evidence is below freeze threshold', () => {
  const neuron = new SignalPreservingNeuron('background', {
    weights: [1, 1, 1, 1], background: 0.1,
    betaT: 0, betaC: 0, tauG: 0.2,
    etaUp: 0.1, etaDown: 0.2,
    neuron: neuronOptions
  });
  for (let tick = 0; tick < 100; tick += 1) neuron.step([0.3, 0.3, 0.3, 0.3]);
  assert.ok(neuron.background > 0.25);
});

test('multi-input temporal evidence is computed separately from raw activity', () => {
  const neuron = new SignalPreservingNeuron('evidence', {
    weights: [1, 1, 1, 1], lambdaZ: 0.5, betaT: 0.4, betaC: 0.4,
    neuron: neuronOptions
  });
  for (let tick = 0; tick < 5; tick += 1) neuron.step([1, 1, 1, 1]);
  assert.ok(neuron.lastMetrics.temporalEvidence > 0);
  assert.ok(neuron.lastMetrics.corroboration > 0);
  assert.ok(neuron.lastMetrics.signalGate > 0);
});

test('recovery load accumulates for sustained uncorroborated input and releases at baseline', () => {
  const neuron = new SignalPreservingNeuron('recovery', {
    weights: [1, 1, 1, 1], background: 0.1,
    betaT: 0.2, betaC: 0.2, tauG: 0.25,
    deltaH: 0.02, etaLoad: 0.2, rhoRelease: 0.5, hMax: 0.8,
    neuron: neuronOptions
  });
  for (let tick = 0; tick < 30; tick += 1) neuron.step([0.9, 0, 0, 0]);
  const loaded = neuron.recoveryLoad;
  assert.ok(loaded > 0);
  for (let tick = 0; tick < 5; tick += 1) neuron.step([0.1, 0.1, 0.1, 0.1]);
  assert.ok(neuron.recoveryLoad < loaded);
});

test('rejects invalid inputs and parameter combinations', () => {
  assert.throws(() => new SignalPreservingNeuron('bad', { weights: [] }));
  assert.throws(() => new SignalPreservingNeuron('bad', { weights: [0, 0] }));
  assert.throws(() => new SignalPreservingNeuron('bad', { betaT: 0.8, betaC: 0.8 }));
  const neuron = new SignalPreservingNeuron('input', { weights: [1, 1], neuron: neuronOptions });
  assert.throws(() => neuron.step([0.1]));
  assert.throws(() => neuron.step([0.1, 1.2]));
  assert.throws(() => neuron.step([0.1, Number.NaN]));
});

test('versioned snapshot restores state and produces the same next response', () => {
  const original = new SignalPreservingNeuron('persist', { weights: [1, 2, 1], neuron: neuronOptions });
  for (let tick = 0; tick < 20; tick += 1) original.step([0.2, 0.5, 0.1]);
  const restored = SignalPreservingNeuron.fromJSON(JSON.parse(JSON.stringify(original.toJSON())));
  const input = [0.8, 0.2, 0.4];
  assert.equal(restored.step(input), original.step(input));
  assert.deepEqual(restored.toJSON(), original.toJSON());
});
