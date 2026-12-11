import test from 'node:test';
import assert from 'node:assert/strict';
import {
  R002_SEEDS, R002_LEARNING_RATE, applyOjaUpdate,
  runR002, runR002Seed
} from './r002.mjs';

test('R002 fixes the approved ten seeds and Oja learning rate', () => {
  assert.deepEqual(R002_SEEDS, [63, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
  assert.equal(R002_LEARNING_RATE, 0.001);
});

test('Oja update is symmetric, local, finite and preserves absent edges', () => {
  const weights = [
    [0, 0.2, 0, 0],
    [0.2, 0, -0.3, 0],
    [0, -0.3, 0, 0],
    [0, 0, 0, 0]
  ];
  const edges = [[0, 1], [1, 2]];
  const before = weights.map(row => [...row]);
  applyOjaUpdate(weights, [0.5, -0.25, 0.75, 0.1], edges);
  assert.equal(weights[0][1], weights[1][0]);
  assert.equal(weights[1][2], weights[2][1]);
  assert.equal(weights[0][2], 0);
  assert.equal(weights[0][3], 0);
  assert.equal(weights[3][3], 0);
  assert.notEqual(weights[0][1], before[0][1]);
  assert.ok(weights.flat().every(Number.isFinite));
});

test('R002 one-seed run is deterministic and reports all frozen-protocol invariants', () => {
  const first = runR002Seed(63);
  const second = runR002Seed(63);
  assert.deepEqual(first.byDelay, second.byDelay);
  const { adaptationMs: firstAdaptationMs, ...firstDiagnostics } = first.adaptiveDiagnostics;
  const { adaptationMs: secondAdaptationMs, ...secondDiagnostics } = second.adaptiveDiagnostics;
  assert.deepEqual(firstDiagnostics, secondDiagnostics);
  assert.ok(firstAdaptationMs >= 0 && secondAdaptationMs >= 0);
  assert.deepEqual(first.stability, second.stability);
  assert.equal(first.initialSpectralRadius, second.initialSpectralRadius);
  assert.equal(first.adaptiveDiagnostics.edgeCount > 0, true);
  assert.equal(first.adaptiveDiagnostics.maskPreserved, true);
  assert.equal(first.adaptiveDiagnostics.symmetryPreserved, true);
  assert.ok(Math.abs(first.adaptiveDiagnostics.postScaleSpectralRadius - 0.9) < 1e-8);
  assert.ok(first.adaptiveDiagnostics.changedEdges > 0);
  assert.ok(first.adaptiveDiagnostics.adaptationSaturationFraction >= 0 && first.adaptiveDiagnostics.adaptationSaturationFraction <= 1);
  assert.equal(first.adaptiveDiagnostics.adaptationNonFiniteStates, 0);
  assert.ok(first.adaptiveDiagnostics.postScaleWeightDeltaFrobenius > 0);
  for (const delay of [1, 2, 5, 10, 20]) {
    const row = first.byDelay[delay];
    assert.equal(row.fixedTrainSamples, 3360);
    assert.equal(row.adaptiveTrainSamples, 3360);
    assert.equal(row.fixedTestSamples, 1680);
    assert.equal(row.adaptiveTestSamples, 1680);
    assert.ok(row.fixedAccuracy >= 0 && row.fixedAccuracy <= 1);
    assert.ok(row.adaptiveAccuracy >= 0 && row.adaptiveAccuracy <= 1);
    assert.ok(Number.isFinite(row.adaptiveMinusFixed));
  }
});

test('R002 refuses unapproved or duplicate seed allocations', () => {
  assert.throws(() => runR002Seed(62), /approved range/);
  assert.throws(() => runR002Seed(73), /approved range/);
  assert.throws(() => runR002([62, 63, 64, 65, 66, 67, 68, 69, 70, 71]), /approved fresh seeds/);
  assert.throws(() => runR002([63, 63, 64, 65, 66, 67, 68, 69, 70, 71]), /approved fresh seeds/);
  assert.throws(() => runR002(R002_SEEDS.slice(0, 9)), /approved fresh seeds/);
});
