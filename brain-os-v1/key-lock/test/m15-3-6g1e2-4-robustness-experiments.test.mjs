import test from 'node:test';
import assert from 'node:assert/strict';
import { ROBUSTNESS_DESIGN, runRobustnessExperiments } from '../src/m15-3-6g1e2-4-robustness-experiments.mjs';

test('design covers five independent stressors, compound condition and clean reference', () => {
  assert.deepEqual(ROBUSTNESS_DESIGN.conditions, ['clean', 'autocorrelation', 'missingness', 'sensor-noise', 'class-imbalance', 'baseline-drift', 'compound']);
  assert.equal(ROBUSTNESS_DESIGN.contexts.length * ROBUSTNESS_DESIGN.regimes.length * ROBUSTNESS_DESIGN.conditions.length, 140);
});

test('rejects duplicate, too-small and reserved final-test seed partitions', () => {
  assert.throws(() => runRobustnessExperiments({ seeds: [1, 1] }), /20 unique/);
  assert.throws(() => runRobustnessExperiments({ seeds: Array.from({length: 20}, (_, i) => i + 19501) }), /reserved/);
});

test('experiment is deterministic, complete and never promotes', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => 86001 + i);
  const first = runRobustnessExperiments({ seeds });
  const second = runRobustnessExperiments({ seeds });
  assert.equal(first.schema, 'm15.3.6g1e2-4-v1');
  assert.equal(first.strata.length, 140);
  assert.equal(first.stationaryFalseAlarm.length, 28);
  assert.deepEqual(first.strata, second.strata);
  assert.equal(first.summary.automaticPromotion, false);
  assert.equal(first.summary.candidateStatus, 'diagnostic-only; no promotion decision');
  assert.ok(first.strata.every(row => row.detection >= 0 && row.detection <= 1));
  assert.ok(first.strata.every(row => row.detectionInterval.lower95 <= row.detectionInterval.upper95));
  assert.ok(first.comparisons.some(row => row.condition === 'compound'));
});

test('missingness is reflected in observed-data coverage', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => 87001 + i);
  const result = runRobustnessExperiments({ seeds });
  const clean = result.strata.find(row => row.context === 'standard-forward' && row.regime === 'moderate-abrupt' && row.condition === 'clean');
  const missing = result.strata.find(row => row.context === 'standard-forward' && row.regime === 'moderate-abrupt' && row.condition === 'missingness');
  assert.equal(clean.observedFraction, 1);
  assert.ok(missing.observedFraction < 1);
});
