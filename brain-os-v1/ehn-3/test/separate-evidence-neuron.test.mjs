import test from 'node:test';
import assert from 'node:assert/strict';
import { SeparateEvidenceNeuron } from '../src/separate-evidence-neuron.mjs';

const neuronOptions = {
  leak: 0.8, threshold: 1, resetPotential: 0,
  adaptationDecay: 0.9, adaptationIncrement: 0.05, refractorySteps: 1
};

test('single-channel evidence is not divided by the number of afferents', () => {
  const neuron = new SeparateEvidenceNeuron('single-path', {
    weights: [1, 1, 1, 1], thetaSLow: 0.05, thetaSHigh: 0.3,
    lambdaZ: 0.5, neuron: neuronOptions
  });
  for (let i = 0; i < 8; i += 1) neuron.step([1, 0, 0, 0]);
  assert.ok(neuron.lastMetrics.singleEvidence > 0.9);
  assert.equal(neuron.lastMetrics.multiEvidence, 0);
});

test('multi-channel evidence is separately measured', () => {
  const neuron = new SeparateEvidenceNeuron('multi-path', {
    weights: [1, 1, 1, 1], lambdaZ: 0.5, thetaP: 0.1,
    pMin: 0.5, neuron: neuronOptions
  });
  for (let i = 0; i < 8; i += 1) neuron.step([1, 1, 0, 0]);
  // The documented residual mean divides by N-1, including inactive channels.
  assert.ok(neuron.lastMetrics.multiEvidence > 0.3);
  assert.ok(neuron.lastMetrics.singleEvidence > 0);
});

test('temporal onset pathway responds to repeated pulses and decays during a plateau', () => {
  const neuron = new SeparateEvidenceNeuron('temporal-path', {
    weights: [1], lambdaR: 0.5, rMin: 0.1, lambdaZ: 0.5,
    neuron: neuronOptions
  });
  neuron.step([1]);
  const afterOnset = neuron.temporalTrace;
  neuron.step([1]);
  assert.ok(neuron.temporalTrace < afterOnset);
  neuron.step([0]);
  neuron.step([1]);
  assert.ok(neuron.lastMetrics.temporalEvidence > 0);
});

test('common-mode analysis is exposed separately and does not directly alter gate', () => {
  const options = { weights: [1, 1, 1, 1], lambdaZ: 0.5, lambdaR: 0.5, lambdaK: 0.5, neuron: neuronOptions };
  const shared = new SeparateEvidenceNeuron('shared', options);
  const varied = new SeparateEvidenceNeuron('varied', options);
  for (let i = 0; i < 8; i += 1) {
    shared.step([0.8, 0.8, 0.8, 0.8]);
    varied.step([0.8, 0, 0.8, 0]);
  }
  assert.ok(shared.lastMetrics.commonModeEvidence > varied.lastMetrics.commonModeEvidence);
  assert.equal(shared.lastMetrics.signalGate, varied.lastMetrics.signalGate);
});

test('all pathway states and scores remain bounded under mixed inputs', () => {
  const neuron = new SeparateEvidenceNeuron('bounds', { weights: [1, 2, 1, 3], neuron: neuronOptions });
  for (let t = 0; t < 500; t += 1) {
    neuron.step([t % 2, (t % 7) / 7, (t % 3) / 3, 0.2]);
    const m = neuron.lastMetrics;
    for (const key of ['singleEvidence', 'multiEvidence', 'temporalEvidence', 'commonModeEvidence', 'signalGate']) {
      assert.ok(m[key] >= 0 && m[key] <= 1, key);
    }
    assert.ok(neuron.traces.every((v) => v >= 0 && v <= 1));
    assert.ok(neuron.temporalTrace >= 0 && neuron.temporalTrace <= 1);
    assert.ok(neuron.commonModeTrace >= 0 && neuron.commonModeTrace <= 1);
    assert.ok(neuron.background >= 0 && neuron.background <= 1);
    assert.ok(neuron.recoveryLoad >= 0 && neuron.recoveryLoad <= neuron.parameters.hMax);
  }
});

test('validates input and parameter ranges', () => {
  assert.throws(() => new SeparateEvidenceNeuron('bad', { thetaSHigh: 0.01, thetaSLow: 0.1 }));
  const neuron = new SeparateEvidenceNeuron('validation', { weights: [1, 1], neuron: neuronOptions });
  assert.throws(() => neuron.step([0.1]));
  assert.throws(() => neuron.step([0.1, 2]));
  assert.throws(() => neuron.step([0.1, Number.NaN]));
});

test('versioned snapshot restores every pathway and next response', () => {
  const original = new SeparateEvidenceNeuron('restore', { weights: [1, 2, 1], neuron: neuronOptions });
  for (let t = 0; t < 20; t += 1) original.step([t % 2, 0.4, 0.1]);
  const restored = SeparateEvidenceNeuron.fromJSON(JSON.parse(JSON.stringify(original.toJSON())));
  const input = [0.8, 0.2, 0.4];
  assert.equal(restored.step(input), original.step(input));
  assert.deepEqual(restored.toJSON(), original.toJSON());
});
