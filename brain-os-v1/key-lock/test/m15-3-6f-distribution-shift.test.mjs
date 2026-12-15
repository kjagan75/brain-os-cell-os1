import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runM1536F } from '../src/m15-3-6f-distribution-shift.mjs';

test('M15.3.6F keeps training, validation and confirmation independent', () => {
  const path = join(tmpdir(), 'm15-3-6f-test.json');
  try {
    const r = runM1536F({ outputPath:path });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    const seeds = [...r.design.trainingSeeds, ...r.design.validationSeeds, ...r.design.confirmationSeeds];
    assert.equal(new Set(seeds).size, seeds.length);
    assert.equal(r.design.trainingEpisodes, 24);
    assert.equal(r.design.validationEpisodes, 24);
    assert.equal(r.design.confirmationEpisodes, 48);
    assert.equal(r.design.confirmationUsedForTuning, false);
    assert.equal(r.design.finalTest19501to19600Accessed, false);
    assert.equal(r.promotionAllowed, false);
    assert.equal(r.plannerIntegration, false);
    assert.equal(saved.schema, 'm15-3-6f-distribution-shift-adaptive-confidence-v1');
  } finally { rmSync(path, { force:true }); }
});

test('M15.3.6F reports shift detection and stationary false alarms separately', () => {
  const r = runM1536F();
  for (const method of ['cusum','glr']) {
    assert.ok(r.thresholds.tunedOnValidationOnly[method].threshold > 0);
    assert.ok(r.confirmation[method].byScenario.stationary.episodes > 0);
    assert.equal(r.confirmation[method].byScenario.stationary.detectionRate, null);
    assert.ok(r.confirmation[method].byScenario.abrupt.detectionRate >= 0);
    assert.ok(r.confirmation[method].falseAlarmRate >= 0);
    assert.ok(r.confirmation[method].falseAlarmRate <= 1);
  }
});

test('M15.3.6F adaptive confidence remains isolated from planner promotion', () => {
  const r = runM1536F();
  for (const method of ['cusum','glr']) {
    assert.ok(r.adaptiveConfidence[method].evaluatedEpisodes >= 0);
    const brier = r.adaptiveConfidence[method].meanPostDetectionBrier;
    assert.ok(brier === null || (brier >= 0 && brier <= 2));
  }
  assert.equal(r.promotionAllowed, false);
});
