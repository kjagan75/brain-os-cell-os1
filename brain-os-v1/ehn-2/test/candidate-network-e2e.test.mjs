import test from 'node:test';
import assert from 'node:assert/strict';
import { runCandidateNetworkE2E, renderCandidateNetworkReport } from '../src/candidate-network-e2e.mjs';

test('candidate EHN-2 network learns relevant input and rejects independent distractor at inference', () => {
  const result = runCandidateNetworkE2E();
  assert.equal(result.runs.length, 60);
  assert.deepEqual(result.failures, []);
  const get = (variant) => result.groups.find((r) => r.variant === variant);
  const candidate = get('balanced-neutral-candidate');
  const baseline = get('baseline');
  const staticControl = get('static');
  assert.equal(candidate.relevantResponseRate, 1);
  assert.equal(candidate.distractorResponseRate, 0);
  assert.ok(candidate.meanMargin > baseline.meanMargin);
  assert.equal(staticControl.relevantResponseRate, 0);
  assert.equal(staticControl.distractorResponseRate, 0);
});

test('network report records frozen inference and EHN-1 neuron reuse', () => {
  const report = renderCandidateNetworkReport(runCandidateNetworkE2E());
  assert.ok(report.includes('learning is disabled'));
  assert.ok(report.includes('EHN-1 neuron dynamics'));
});
