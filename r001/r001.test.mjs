import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, buildReservoir, makeDatasetSeeds, makeRandom, runExperiment, runSequence } from './r001.mjs';

test('seeded random generator is reproducible', () => {
  const a = makeRandom(42), b = makeRandom(42);
  assert.deepEqual(Array.from({ length: 10 }, a), Array.from({ length: 10 }, b));
});

test('R001 is deterministic and reports a separate test set', () => {
  const first = runExperiment();
  const second = runExperiment();
  assert.deepEqual(first, second);
  assert.equal(first.config.cells, 100);
  assert.ok(first.trainSamples > 0);
  assert.ok(first.testSamples > 0);
  assert.ok(first.reservoirAccuracy >= 0 && first.reservoirAccuracy <= 1);
  assert.ok(first.persistenceBaselineAccuracy >= 0 && first.persistenceBaselineAccuracy <= 1);
});

test('invalid configurations fail fast', () => {
  assert.throws(() => runExperiment({ cells: 99 }), /Invalid R001 configuration/);
  assert.throws(() => runExperiment({ sequenceLength: DEFAULT_CONFIG.washout }), /Invalid R001 configuration/);
});

test('reservoir dimensions and state values remain finite', () => {
  const reservoir = buildReservoir(DEFAULT_CONFIG);
  assert.equal(reservoir.input.length, DEFAULT_CONFIG.cells);
  assert.equal(reservoir.weights.length, DEFAULT_CONFIG.cells);
  assert.ok(reservoir.weights.every(row => row.length === DEFAULT_CONFIG.cells));
  const state = runSequence([0, 1, 1, 0, 1, 0], reservoir);
  assert.equal(state.length, DEFAULT_CONFIG.cells);
  assert.ok(state.every(Number.isFinite));
});

test('reservoir responds to input values and sequence order', () => {
  const reservoir = buildReservoir(DEFAULT_CONFIG);
  const zeros = runSequence(Array(12).fill(0), reservoir);
  const ones = runSequence(Array(12).fill(1), reservoir);
  assert.notDeepEqual(zeros, ones);

  const firstOrder = runSequence([0, 0, 1, 1, 0, 1, 0, 1], reservoir);
  const secondOrder = runSequence([1, 0, 1, 0, 1, 0, 0, 1], reservoir);
  assert.notDeepEqual(firstOrder, secondOrder);
});

test('training and test sequence seed sets are disjoint and reproducible', () => {
  const first = makeDatasetSeeds(DEFAULT_CONFIG);
  const second = makeDatasetSeeds(DEFAULT_CONFIG);
  assert.deepEqual(first, second);
  assert.equal(new Set(first.train).size, first.train.length);
  assert.equal(new Set(first.test).size, first.test.length);
  assert.equal(first.train.filter(seed => first.test.includes(seed)).length, 0);
});
