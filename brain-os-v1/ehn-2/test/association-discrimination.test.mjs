import test from 'node:test';
import assert from 'node:assert/strict';
import { runAssociationDiscrimination, renderAssociationReport } from '../src/association-discrimination.mjs';

test('balanced-neutral STDP learns relevant input while suppressing independent distractor', () => {
  const result = runAssociationDiscrimination();
  assert.equal(result.runs.length, 60);
  assert.deepEqual(result.failures, []);
  const get = (variant) => result.groups.find((r) => r.variant === variant);
  const baseline = get('baseline');
  const candidate = get('balanced-neutral-coincidence');
  const control = get('static');
  assert.ok(candidate.meanRelevantWeight >= baseline.meanRelevantWeight - 1e-12);
  assert.ok(candidate.meanDistractorWeight < baseline.meanDistractorWeight);
  assert.ok(candidate.meanMargin > baseline.meanMargin);
  assert.equal(candidate.positiveMarginRate, 1);
  assert.equal(control.meanMargin, 0);
});

test('association report identifies relevant and distractor input conditions', () => {
  const report = renderAssociationReport(runAssociationDiscrimination());
  for (const term of ['Relevant source', 'Distractor source', 'Static control', 'positive-margin rate']) {
    assert.ok(report.toLowerCase().includes(term.toLowerCase()), term);
  }
});
