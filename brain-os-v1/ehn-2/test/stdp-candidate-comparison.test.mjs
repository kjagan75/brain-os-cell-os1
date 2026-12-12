import test from 'node:test';
import assert from 'node:assert/strict';
import { runStdpCandidateComparison, renderStdpCandidateReport } from '../src/stdp-candidate-comparison.mjs';

test('balanced STDP variants reduce independent-stream drift and preserve timing discrimination', () => {
  const result = runStdpCandidateComparison();
  assert.equal(result.runs.length, 660);
  assert.deepEqual(result.failures, []);
  const group = (variant, pattern, delay = null) =>
    result.groups.find((r) => r.variant === variant && r.pattern === pattern && r.delay === delay);
  const baselineIndependent = group('baseline', 'independent').meanFinalWeight;
  const balancedIndependent = group('balanced-rates', 'independent').meanFinalWeight;
  const neutralIndependent = group('balanced-neutral-coincidence', 'independent').meanFinalWeight;
  assert.ok(balancedIndependent < baselineIndependent);
  assert.ok(neutralIndependent <= balancedIndependent);
  for (const variant of ['baseline', 'balanced-rates', 'balanced-neutral-coincidence']) {
    assert.ok(group(variant, 'correlated', 1).meanFinalWeight > group(variant, 'anti-correlated', 1).meanFinalWeight);
  }
});

test('candidate comparison is deterministic and report explains each variant', () => {
  const result = runStdpCandidateComparison();
  const repeated = runStdpCandidateComparison();
  assert.deepEqual(repeated.groups, result.groups);
  const report = renderStdpCandidateReport(result);
  assert.ok(report.includes('balanced-neutral-coincidence'));
  assert.ok(report.includes('identical event schedules and seeds'));
  assert.ok(report.includes('660 runs total'));
});
