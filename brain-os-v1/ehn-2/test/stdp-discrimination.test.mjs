import test from 'node:test';
import assert from 'node:assert/strict';
import { runStdpDiscrimination, renderStdpReport } from '../src/stdp-discrimination.mjs';

test('STDP separates causal and anti-causal timing across deterministic seeds', () => {
  const result = runStdpDiscrimination();
  assert.equal(result.runs.length, 220);
  assert.deepEqual(result.failures, []);
  const causal = result.groups.find((r) => r.pattern === 'correlated' && r.delay === 1);
  const anti = result.groups.find((r) => r.pattern === 'anti-correlated' && r.delay === 1);
  assert.equal(causal.seeds, 20);
  assert.equal(anti.seeds, 20);
  assert.ok(causal.meanFinalWeight > anti.meanFinalWeight);
  for (const row of result.groups) {
    assert.ok(row.meanFinalWeight >= 0 && row.meanFinalWeight <= 2);
    assert.ok(Number.isFinite(row.meanSaturationFraction));
  }
});

test('STDP discrimination report records controls and event delays', () => {
  const report = renderStdpReport(runStdpDiscrimination());
  for (const term of ['correlated', 'anti-correlated', 'independent', '5%', '16', 'saturation']) {
    assert.ok(report.includes(term), term);
  }
});
