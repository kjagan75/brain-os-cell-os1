import test from 'node:test';
import assert from 'node:assert/strict';
import { runStdpHeldoutValidation, renderStdpHeldoutReport } from '../src/stdp-heldout-validation.mjs';

test('balanced-neutral STDP reduces independent drift across held-out rates and preserves timing order', () => {
  const result = runStdpHeldoutValidation();
  assert.equal(result.runs.length, 400);
  assert.deepEqual(result.failures, []);
  const group = (variant, pattern, rate = null, delay = null) =>
    result.groups.find((r) => r.variant === variant && r.pattern === pattern && r.rate === rate && r.delay === delay);
  for (const rate of [0.01, 0.05, 0.1, 0.2]) {
    assert.ok(group('balanced-neutral-coincidence', 'independent', rate).meanFinalWeight <
      group('baseline', 'independent', rate).meanFinalWeight);
  }
  for (const delay of [1, 4, 8]) {
    assert.ok(group('balanced-neutral-coincidence', 'correlated', null, delay).meanFinalWeight >
      group('balanced-neutral-coincidence', 'anti-correlated', null, delay).meanFinalWeight);
  }
});

test('held-out validation report contains all event rates and controls', () => {
  const report = renderStdpHeldoutReport(runStdpHeldoutValidation());
  for (const term of ['1%', '5%', '10%', '20%', 'correlated', 'anti-correlated', 'balanced-neutral-coincidence']) {
    assert.ok(report.includes(term), term);
  }
});
