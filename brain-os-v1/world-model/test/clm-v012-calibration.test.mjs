import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectOneStandardError, buildClmV012CalibrationGrid,
  summariseClmV012Stability, CLM_V012_CALIBRATION_SEEDS
} from '../src/clm-v012-calibration.mjs';

function fixtureRows(count = 24) {
  return Array.from({ length: count }, (_, i) => {
    const x = Array.from({ length: 8 }, (_, j) => Math.sin((i + 1) * (j + 2) * 0.17));
    const action = [Math.cos(i * 0.31), Math.sin(i * 0.23)];
    return { x, action, y: 0.2 + 0.3 * x[0] - 0.1 * x[1] + 0.15 * action[0] };
  });
}

test('calibration partition is exactly the frozen 20-seed range', () => {
  assert.equal(CLM_V012_CALIBRATION_SEEDS.length, 20);
  assert.equal(CLM_V012_CALIBRATION_SEEDS[0], 2101);
  assert.equal(CLM_V012_CALIBRATION_SEEDS.at(-1), 2120);
});

test('one-standard-error selection uses seed-level errors and prefers compact models', () => {
  const result = selectOneStandardError([
    { key: 'wide', seedErrors: [0.09, 0.11, 0.10, 0.10], meanFeatureCount: 15 },
    { key: 'compact', seedErrors: [0.10, 0.10, 0.10, 0.11], meanFeatureCount: 12 },
    { key: 'tiny', seedErrors: [0.20, 0.21, 0.20, 0.21], meanFeatureCount: 11 }
  ]);
  assert.equal(result.minimumErrorConfiguration.key, 'wide');
  assert.equal(result.selected.key, 'compact');
  assert.ok(result.oneStandardError > 0);
  assert.deepEqual(result.eligibleKeys.sort(), ['compact', 'wide']);
});

test('one-standard-error selection rejects malformed or insufficient seed summaries', () => {
  assert.throws(() => selectOneStandardError([]), /non-empty/);
  assert.throws(() => selectOneStandardError([{ key: 'bad', seedErrors: [0.1], meanFeatureCount: 1 }]), /at least two/);
  assert.throws(() => selectOneStandardError([{ key: 'bad', seedErrors: [0.1, NaN], meanFeatureCount: 1 }]), /finite/);
});

test('calibration grid has six A configurations and 80 B configurations', () => {
  const grid = buildClmV012CalibrationGrid(fixtureRows());
  assert.equal(grid.filter(item => item.method === 'A').length, 6);
  assert.equal(grid.filter(item => item.method === 'B').length, 80);
  assert.deepEqual([...new Set(grid.filter(item => item.method === 'B').map(item => item.options.rho))], [0.25, 0.5, 0.75, 1]);
  for (const rho of [0.25, 0.5, 0.75, 1]) {
    const values = grid.filter(item => item.method === 'B' && item.options.rho === rho);
    assert.equal(values.length, 20);
    assert.equal(values[0].options.alphaFraction, 1);
    assert.ok(values[0].options.alphaFraction > values.at(-1).options.alphaFraction);
    assert.ok(Math.abs(values.at(-1).options.alphaFraction - 1e-3) < 1e-12);
    assert.equal(Object.hasOwn(values[0].options, 'alpha'), false);
  }
});

test('resample stability reports feature identity and prediction variation separately', () => {
  const rows = fixtureRows(8);
  const a = { selected: [0, 1, 11], predict: () => 0.2 };
  const b = { selected: [0, 1, 12], predict: () => 0.25 };
  const c = { selected: [0, 1, 11], predict: () => 0.22 };
  const result = summariseClmV012Stability([a, b, c], rows);
  assert.equal(result.resampleCount, 3);
  assert.deepEqual(result.nonlinearSelectionFrequencies, [
    { feature: 11, selectedIn: 2, selectionRate: 2 / 3 },
    { feature: 12, selectedIn: 1, selectionRate: 1 / 3 }
  ]);
  assert.ok(result.meanPairwiseJaccard > 0 && result.meanPairwiseJaccard < 1);
  assert.ok(Math.abs(result.meanPredictionRange - 0.05) < 1e-12);
  assert.ok(Math.abs(result.maximumPredictionRange - 0.05) < 1e-12);
});
