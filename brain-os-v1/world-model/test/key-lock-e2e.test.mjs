import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runKeyLockEndToEnd, keyLockObservation } from '../src/key-lock-e2e.mjs';

test('Key/Lock environment exposes numeric observations and feedback only', () => {
  const positive = keyLockObservation(0, 2, [1, 0]);
  const negative = keyLockObservation(0, 3, [1, 0]);
  const wait = keyLockObservation(0, 2, [0, 1]);
  assert.deepEqual(Object.keys(positive).sort(), ['action', 'x', 'y']);
  assert.equal(positive.x.length, 8);
  assert.equal(positive.y, 1);
  assert.equal(negative.y, 0);
  assert.equal(wait.y, 0);
});

test('Key/Lock end-to-end lifecycle persists, restarts and evaluates balanced unseen pairings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-key-lock-test-'));
  try {
    const result = runKeyLockEndToEnd({ databasePath: join(dir, 'model.sqlite') });
    assert.equal(result.partition.trainingPairCount, 12);
    assert.equal(result.partition.heldOutPairCount, 4);
    assert.equal(result.partition.identityCoverageVerified, true);
    assert.equal(result.partition.uniqueTrainingRows, 24);\n    assert.equal(result.partition.trainingEpisodes, 20);\n    assert.equal(result.partition.trainingRows, 480);
    assert.equal(result.partition.heldOutRows, 8);
    assert.equal(result.restart.predictionsExactlyRecovered, true);
    assert.equal(result.restart.maxAbsolutePredictionDifference, 0);
    assert.equal(result.learning.retainedObservationRows, 0);
    assert.equal(result.continuedLearning.updateCountAfterFeedback, result.learning.trainingUpdates + 1);
    assert.equal(result.transfer.alwaysInteractAccuracy, 0.5);
    assert.equal(result.transfer.alwaysWaitAccuracy, 0.5);
    assert.ok(result.learning.selectedFeatureCount >= 11);
    assert.ok(Number.isFinite(result.transfer.heldOutMae));
    assert.ok(Number.isFinite(result.resources.elapsedMs));
    assert.ok(result.resources.sqliteBytes > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
