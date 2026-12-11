import test from 'node:test';
import assert from 'node:assert/strict';
import { runCandidateResourceProbe, renderCandidateResourceReport } from '../src/candidate-resource-probe.mjs';

test('candidate resource probe stays finite and weight-bounded at all tested sizes', () => {
  const result = runCandidateResourceProbe();
  assert.equal(result.rows.length, 6);
  assert.deepEqual(result.failures, []);
  for (const row of result.rows) {
    assert.ok(row.elapsedMs >= 0);
    assert.ok(row.microsecondsPerUpdate >= 0);
    assert.equal(row.invalid, 0);
  }
  assert.ok(renderCandidateResourceReport(result).includes('500'));
});
