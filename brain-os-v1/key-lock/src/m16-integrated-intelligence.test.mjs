import test from 'node:test';
import assert from 'node:assert/strict';
import { runReasoning } from '../../../brain-os/reasoning/reasoning-engine.mjs';
import { buildM16ReasoningInput } from './m16-integrated-intelligence.mjs';

test('M16 bridges a learned changed transition into a replayable planning inference', () => {
  const input = buildM16ReasoningInput({
    source: 'experiment:m13-held-out-transfer-training',
    learnedConveyorPrediction: { supported: true, deltaX: 2, deltaY: 0 }
  });
  const result = runReasoning(input);
  const conclusion = result.derivedFacts.find(item => item.predicate === 'planner_requires_replanning');
  assert.ok(conclusion);
  assert.deepEqual(conclusion.args, ['conveyor', 'right', 2, 0]);
  assert.equal(result.proofTrace.length, 1);
  assert.deepEqual(result.proofTrace[0].premiseIds,
    ['m16:changed-transition-context', 'm16:learned-transition']);
  assert.equal(result.status, 'completed');
});

test('M16 does not infer a replanning requirement when the learned transition matches the prior', () => {
  const input = buildM16ReasoningInput({
    source: 'experiment:standard-transition',
    learnedConveyorPrediction: { supported: true, deltaX: 1, deltaY: 0 }
  });
  const result = runReasoning(input);
  assert.equal(result.derivedFacts.some(item => item.predicate === 'planner_requires_replanning'), false);
});

test('M16 rejects unsupported or unprovenanced learned transition inputs', () => {
  assert.throws(() => buildM16ReasoningInput({
    source: 'experiment:missing-support',
    learnedConveyorPrediction: { supported: false, deltaX: 2, deltaY: 0 }
  }), /supported learned conveyor prediction/);
  assert.throws(() => buildM16ReasoningInput({
    source: '',
    learnedConveyorPrediction: { supported: true, deltaX: 2, deltaY: 0 }
  }), /evidence source/);
});
