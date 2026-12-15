import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  M1536B_SEED_PARTITIONS, assertDisjointSeedPartitions
} from '../src/m15-3-6b-calibration.mjs';
import { runM1536CExperiment } from '../src/m15-3-6c-experiment.mjs';

test('M15.3.6C keeps training, calibration and final-test seeds disjoint', () => {
  assertDisjointSeedPartitions();
  assert.equal(M1536B_SEED_PARTITIONS.training.length, 12);
  assert.equal(M1536B_SEED_PARTITIONS.calibration.length, 100);
  assert.equal(M1536B_SEED_PARTITIONS.finalTest.length, 100);
});

test('M15.3.6C runs frozen-estimator calibration on independent trajectories and reserves final test', () => {
  const outputPath = join(tmpdir(), 'm15-3-6c-calibration-test.json');
  try {
    const report = runM1536CExperiment({ outputPath });
    const saved = JSON.parse(readFileSync(outputPath, 'utf8'));
    assert.equal(report.schema, 'm15-3-6c-independent-experiment-v1');
    assert.equal(report.estimator.frozenBeforeCalibration, true);
    assert.equal(report.design.estimatorUpdatedDuringCalibration, false);
    assert.equal(report.design.trainingEpisodes, 24);
    assert.equal(report.design.calibrationEpisodes, 200);
    assert.equal(report.design.finalTestExecuted, false);
    assert.equal(report.finalTestAccessed, false);
    assert.equal(report.promotionAllowed, false);
    assert.equal(report.calibration.partition, 'calibration');
    assert.equal(report.calibration.seeds.length, 100);
    assert.ok(report.calibration.predictionCount > 0);
    assert.deepEqual(saved.calibration, report.calibration);
    assert.equal(saved.design.finalTestExecuted, false);
  } finally {
    rmSync(outputPath, { force: true });
  }
});
