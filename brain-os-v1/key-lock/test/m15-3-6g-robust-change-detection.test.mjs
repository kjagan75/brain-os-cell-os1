import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runM1536G } from '../src/m15-3-6g-robust-change-detection.mjs';

test('M15.3.6G uses disjoint partitions and preserves the C final-test reserve', () => {
  const path = join(tmpdir(), 'm15-3-6g-test.json');
  try {
    const r = runM1536G({ outputPath: path });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    const seeds = [...r.design.trainingSeeds, ...r.design.validationSeeds, ...r.design.confirmationSeeds];
    assert.equal(new Set(seeds).size, seeds.length);
    assert.equal(r.design.confirmationUsedForTuning, false);
    assert.equal(r.design.finalTest19501to19600Accessed, false);
    assert.equal(r.promotionAllowed, false);
    assert.equal(r.plannerIntegration, false);
    assert.equal(saved.schema, 'm15-3-6g-robust-change-detection-v1');
  } finally { rmSync(path, { force: true }); }
});

test('M15.3.6G compares CUSUM, GLR and Bayesian online change-point detection', () => {
  const r = runM1536G();
  for (const method of ['cusum', 'glr', 'bocpd']) {
    assert.ok(r.tuning.thresholds[method].threshold > 0);
    assert.ok(r.confirmation[method].stationaryFalseAlarmRate >= 0);
    assert.ok(r.confirmation[method].stationaryFalseAlarmRate <= 1);
    assert.ok(r.confirmation[method].detectionRate >= 0);
    assert.ok(r.confirmation[method].detectionRate <= 1);
  }
});

test('M15.3.6G reports proper predictive scores and calibration diagnostics', () => {
  const r = runM1536G();
  for (const method of ['cusum', 'glr', 'bocpd']) {
    for (const estimator of ['adaptive', 'frozenBaseline']) {
      const score = r.adaptiveConfidence[method][estimator];
      assert.ok(score.count > 0);
      assert.ok(score.brier >= 0 && score.brier <= 2);
      assert.ok(score.logLoss >= 0);
      assert.ok(score.ece >= 0 && score.ece <= 1);
    }
  }
  assert.equal(r.acceptance.promotionAllowed, false);
});
