import test from 'node:test';
import assert from 'node:assert/strict';
import { runAssociationRetention, renderAssociationRetentionReport } from '../src/association-retention.mjs';

test('balanced-neutral STDP learns B and returns to A without resetting synapse state', () => {
  const result = runAssociationRetention();
  assert.equal(result.runs.length, 60);
  assert.deepEqual(result.failures, []);
  const get = (variant, phase) => result.groups.find((r) => r.variant === variant && r.phase === phase);
  const candidateA = get('balanced-neutral-coincidence', 'A');
  const candidateB = get('balanced-neutral-coincidence', 'B');
  const candidateReturn = get('balanced-neutral-coincidence', 'A-return');
  assert.equal(candidateA.positiveMarginRate, 1);
  assert.equal(candidateB.positiveMarginRate, 1);
  assert.equal(candidateReturn.positiveMarginRate, 1);
  assert.ok(result.candidateSummary.meanARetentionFraction > 0.8);
  assert.ok(result.candidateSummary.meanBAcquisition > 0);
  assert.ok(result.candidateSummary.meanAReturnRecovery > 0);
  assert.ok(candidateB.meanRelevantMargin > get('baseline', 'B').meanRelevantMargin);
});

test('retention report records sequence, no-reset condition and recovery', () => {
  const report = renderAssociationRetentionReport(runAssociationRetention());
  for (const term of ['A → B → A-return', 'no reset or replay', 'A retention fraction', 'B acquisition', 'A recovery']) {
    assert.ok(report.includes(term), term);
  }
});
