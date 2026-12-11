import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, makeRandom, runExperiment } from './r001.mjs';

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
