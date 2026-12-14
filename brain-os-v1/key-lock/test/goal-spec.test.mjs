import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CognitiveLoopAgent } from '../src/cognitive-loop.mjs';
import { GoalDirectedExecutor } from '../src/goal-executor.mjs';
import { GoalSpecification } from '../src/goal-spec.mjs';
import { KeyLockEnvironment, exploreEpisode } from '../src/key-lock.mjs';

function withDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m35-'));
  const path = join(dir, 'memory.sqlite');
  try { return run(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

const alternativeGoal = {
  id: 'secure-access-and-finish-v1',
  description: 'Obtain access credentials and finish at the destination.',
  successCondition: { path: 'done', equals: true },
  subgoals: [
    { id: 'obtain-access', completionCondition: { path: 'hasKey', equals: true } },
    { id: 'arrive-at-destination', completionCondition: { path: 'done', equals: true } }
  ]
};

test('declarative goal specification resolves subgoals from observed state', () => {
  const spec = new GoalSpecification(alternativeGoal);
  assert.equal(spec.activeSubgoal({ hasKey: false, done: false }), 'obtain-access');
  assert.equal(spec.activeSubgoal({ hasKey: true, done: false }), 'arrive-at-destination');
  assert.equal(spec.activeSubgoal({ hasKey: true, done: true }), 'completed');
  assert.equal(spec.isComplete({ done: true }), true);
});

test('same cognitive executor completes a differently named declarative goal', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(cognitive.agent, seed, 220);
    const environment = new KeyLockEnvironment({ seed: 1011 });
    const result = new GoalDirectedExecutor(cognitive).execute(environment, {
      goalId: 'm35-alternative-1011', maxSteps: 80, goalSpec: alternativeGoal
    });

    assert.equal(result.status, 'completed');
    assert.equal(result.activeSubgoal, 'completed');
    assert.equal(result.goalSpecification.id, alternativeGoal.id);
    assert.ok(result.progress.some(item => item.subgoal === 'obtain-access'));
    assert.ok(result.progress.some(item => item.subgoal === 'arrive-at-destination'));
    assert.equal(result.progress.at(-1).done, true);
    cognitive.close();
  });
});

test('goal specification is persisted and cannot silently change on resume', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    const executor = new GoalDirectedExecutor(cognitive);
    const environment = new KeyLockEnvironment({ seed: 1012 });
    const first = executor.execute(environment, {
      goalId: 'm35-persist-1012', maxSteps: 1, goalSpec: alternativeGoal
    });
    assert.equal(first.status, 'paused');
    assert.equal(first.goalSpecification.id, alternativeGoal.id);
    assert.throws(() => executor.execute(environment, {
      goalId: 'm35-persist-1012', maxSteps: 1,
      goalSpec: { ...alternativeGoal, id: 'silently-changed-goal' }
    }), /different goal specification/);
    cognitive.close();
  });
});

test('invalid or ambiguous goal specifications are rejected', () => {
  assert.throws(() => new GoalSpecification({
    id: 'bad', successCondition: { path: '__proto__.x', equals: true },
    subgoals: [{ id: 'one', completionCondition: { path: 'done', equals: true } }]
  }), /safe property path/);
  assert.throws(() => new GoalSpecification({
    id: 'duplicate', successCondition: { path: 'done', equals: true },
    subgoals: [
      { id: 'same', completionCondition: { path: 'hasKey', equals: true } },
      { id: 'same', completionCondition: { path: 'done', equals: true } }
    ]
  }), /unique/);
});
