import test from 'node:test';
import assert from 'node:assert/strict';
import {
  R001_2_CONFIG, R001_2_DELAYS, R001_2_SEEDS,
  buildR0012Reservoir, makeR0012DatasetSeeds, runR0012, runR0012Seed,
  symmetricEigenvalues
} from './r001.2.mjs';

test('R001.2 fixes the approved ten seeds and five-delay profile', () => {
  assert.deepEqual(R001_2_SEEDS, [53, 54, 55, 56, 57, 58, 59, 60, 61, 62]);
  assert.deepEqual(R001_2_DELAYS, [1, 2, 5, 10, 20]);
});

test('symmetric Jacobi eigensolver returns known eigenvalues and rejects non-symmetric input', () => {
  const values = symmetricEigenvalues([[2, 1], [1, 2]]).sort((a, b) => a - b);
  assert.ok(Math.abs(values[0] - 1) < 1e-10);
  assert.ok(Math.abs(values[1] - 3) < 1e-10);
  assert.throws(() => symmetricEigenvalues([[1, 2], [0, 1]]), /symmetric/);
});

test('reservoir is symmetric and scaled to the declared spectral radius', () => {
  for (const seed of R001_2_SEEDS) {
    const reservoir = buildR0012Reservoir(seed);
    assert.equal(reservoir.input.length, 100);
    assert.equal(reservoir.weights.length, 100);
    for (let i = 0; i < 100; i++) {
      assert.equal(reservoir.weights[i][i], 0);
      for (let j = 0; j < 100; j++) {
        assert.equal(reservoir.weights[i][j], reservoir.weights[j][i]);
        assert.ok(Number.isFinite(reservoir.weights[i][j]));
      }
    }
    assert.ok(Math.abs(reservoir.measuredSpectralRadius - 0.9) < 1e-8);
  }
});

test('paired data schedules are deterministic and train/test disjoint', () => {
  const a = makeR0012DatasetSeeds(53), b = makeR0012DatasetSeeds(53);
  assert.deepEqual(a, b);
  assert.equal(a.train.length, 24);
  assert.equal(a.test.length, 12);
  assert.equal(a.train.some(seed => a.test.includes(seed)), false);
});

test('one paired seed returns complete finite metrics for all delays', () => {
  const result = runR0012Seed(53);
  const repeated = runR0012Seed(53);
  assert.deepEqual(result.byDelay, repeated.byDelay);
  assert.deepEqual(result.stability, repeated.stability);
  assert.equal(result.measuredSpectralRadius, repeated.measuredSpectralRadius);
  assert.deepEqual(Object.keys(result.byDelay).map(Number), R001_2_DELAYS);
  for (const delay of R001_2_DELAYS) {
    const metric = result.byDelay[delay];
    assert.equal(metric.trainSamples, 3360);
    assert.equal(metric.testSamples, 1680);
    for (const key of ['recurrentAccuracy', 'recurrenceDisabledAccuracy', 'persistenceBaselineAccuracy']) {
      assert.ok(metric[key] >= 0 && metric[key] <= 1);
    }
    assert.ok(Number.isFinite(metric.recurrentMinusControl));
  }
  assert.ok(result.stability.recurrent.maxAbsState <= 1);
  assert.ok(result.stability.recurrenceDisabled.maxAbsState <= 1);
});

test('R001.2 rejects seed allocations outside the approved range', () => {
  assert.throws(() => runR0012Seed(52), /approved range/);
  assert.throws(() => runR0012Seed(63), /approved range/);
});

test('R001.2 rejects any seed allocation other than the approved ten-seed range', () => {
  assert.throws(() => runR0012([52, 53, 54, 55, 56, 57, 58, 59, 60, 61]), /approved fresh seeds/);
  assert.throws(() => runR0012([53, 53, 54, 55, 56, 57, 58, 59, 60, 61]), /approved fresh seeds/);
});
