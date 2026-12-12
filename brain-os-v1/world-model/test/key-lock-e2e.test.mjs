import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runKeyLockEndToEnd, keyLockObservation } from '../src/key-lock-e2e.mjs';

test('Key/Lock environment exposes numeric observations and feedback only', () => {
  const positive = keyLockObservation(0, 2);
  const negative = keyLockObservation(0, 3);
  assert.deepEqual(Object.keys(positive).sort(), ['action', 'x', 'y']);
  assert.equal(positive.x.length, 8);
  assert.equal(positive.y, 1);
  assert.equal(negative.y, 0);
  assert.deepEqual(positive.action, [1, 0]);
});

test('Key/Lock end-to-end lifecycle persists, restarts and evaluates balanced unseen pairings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-key-lock-test-'));
  try {
    const result = runKeyLockEndToEnd({ databasePath: join(dir, 'model.sqlite') });
    assert.equal(result.partition.trainingPairCount, 12);
    assert.equal(result.partition.heldOutPairCount, 4);
    assert.equal(result.partition.identityCoverageVerified, true);
    assert.equal(result.partition.uniqueTrainingRows, 12);
    assert.equal(result.partition.trainingEpisodes, 20);
    assert.equal(result.partition.trainingRows, 240);
    assert.equal(result.partition.heldOutRows, 4);
    assert.equal(result.restart.predictionsExactlyRecovered, true);
    assert.equal(result.restart.maxAbsolutePredictionDifference, 0);
    assert.equal(result.learning.retainedObservationRows, 0);
    assert.equal(result.continuedLearning.updateCountAfterFeedback, result.learning.trainingUpdates + 1);
    assert.equal(result.transfer.alwaysInteractAccuracy, 0.5);
    assert.equal(result.transfer.alwaysWaitAccuracy, 0.5);
    assert.ok(result.learning.selectedFeatureCount > 11, 'learner should select at least one nonlinear sensor interaction');
    assert.ok(result.transfer.policy.accuracy > 0.5, `learned policy must beat both constant-action controls: ${JSON.stringify({ selected: result.learning.selectedFeatures, transfer: result.transfer })}`);
    assert.ok(Number.isFinite(result.transfer.heldOutMae));
    assert.ok(Number.isFinite(result.resources.elapsedMs));
    assert.ok(result.resources.sqliteBytes > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
