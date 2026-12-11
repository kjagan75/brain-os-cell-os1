import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIRMATION_SEEDS, runConfirmation } from './r001.1.mjs';

test('R001.1 uses exactly ten predeclared fresh seeds', () => {
  assert.deepEqual(CONFIRMATION_SEEDS, [43, 44, 45, 46, 47, 48, 49, 50, 51, 52]);
  assert.throws(() => runConfirmation([42, 43, 44, 45, 46, 47, 48, 49, 50, 51]), /ten predeclared fresh seeds/);
  assert.throws(() => runConfirmation([43, 43, 44, 45, 46, 47, 48, 49, 50, 51]), /ten predeclared fresh seeds/);
  assert.throws(() => runConfirmation([43, 44]), /ten predeclared fresh seeds/);
});

test('R001.1 aggregates ten complete seed-level results reproducibly', () => {
  const first = runConfirmation();
  const second = runConfirmation();
  assert.deepEqual(first, second);
  assert.equal(first.perSeed.length, 10);
  assert.deepEqual(first.perSeed.map(result => result.seed), CONFIRMATION_SEEDS);
  assert.ok(first.perSeed.every(result => result.trainSamples === 3720 && result.testSamples === 1860));
  assert.ok(first.summary.meanReservoirAccuracy >= 0 && first.summary.meanReservoirAccuracy <= 1);
  assert.ok(first.summary.meanPersistenceBaselineAccuracy >= 0 && first.summary.meanPersistenceBaselineAccuracy <= 1);
  assert.ok(first.summary.seedsBeatingBaseline >= 0 && first.summary.seedsBeatingBaseline <= 10);
  assert.equal(first.summary.meanImprovement,
    Number((first.summary.meanReservoirAccuracy - first.summary.meanPersistenceBaselineAccuracy).toFixed(6)));
});
