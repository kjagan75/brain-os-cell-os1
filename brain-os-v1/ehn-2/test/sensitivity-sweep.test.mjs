import test from 'node:test';
import assert from 'node:assert/strict';
import { runSensitivitySweep, renderSensitivityReport } from '../src/sensitivity-sweep.mjs';

test('deterministic parameter sweep covers every planned control and stays inside declared bounds', () => {
  const result = runSensitivitySweep();
  assert.equal(result.rows.length, 30);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.resources.map((r) => r.units), [10, 100, 500]);
  for (const row of result.rows) {
    assert.ok(row.spikeRate >= 0 && row.spikeRate <= 1);
    assert.ok(row.maxAbsPotential <= 200 + 1e-9);
    assert.ok(row.maxAdaptation >= 0);
    assert.ok(row.finalWeight >= 0 && row.finalWeight <= 2);
    assert.ok(row.saturationFraction >= 0 && row.saturationFraction <= 1);
    for (const key of ['meanPotential', 'meanAdaptation', 'maxTrace']) {
      assert.ok(Number.isFinite(row[key]), key);
    }
  }
});

test('sensitivity report includes envelope, all parameters and resource observations', () => {
  const report = renderSensitivityReport(runSensitivitySweep());
  for (const term of ['Input envelope', 'negative bound', 'leak', 'threshold', 'adaptationDecay',
    'adaptationIncrement', 'refractorySteps', 'aPlus', 'aMinus', 'traceDecay',
    'eventInterval', 'inputAmplitude', 'Resource probe', 'not arbitrary inputs']) {
    assert.ok(report.includes(term), term);
  }
});
