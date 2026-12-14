import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CognitiveLoopAgent } from '../src/cognitive-loop.mjs';
import { GoalDirectedExecutor } from '../src/goal-executor.mjs';
import { KeyLockEnvironment, exploreEpisode } from '../src/key-lock.mjs';

function withDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m34-'));
  const path = join(dir, 'memory.sqlite');
  try { return run(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test('goal executor decomposes, executes and verifies the complete key-lock task', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(cognitive.agent, seed, 220);
    const environment = new KeyLockEnvironment({ seed: 1001 });
    const executor = new GoalDirectedExecutor(cognitive);
    const result = executor.execute(environment, { goalId: 'm34-complete-1001', maxSteps: 80 });

    assert.equal(result.status, 'completed');
    assert.equal(result.activeSubgoal, 'completed');
    assert.ok(result.steps > 0);
    assert.ok(result.progress.some(item => item.subgoal === 'acquire-key'));
    assert.ok(result.progress.some(item => item.subgoal === 'reach-goal'));
    assert.equal(result.progress.at(-1).done, true);
    assert.equal(environment.done, true);
    assert.equal(result.finalPosition.x, environment.goal.x);
    assert.equal(result.finalPosition.y, environment.goal.y);
    cognitive.close();
  });
});

test('goal progress survives executor and cognitive-loop restart and resumes from current environment state', () => {
  withDatabase(path => {
    let cognitive = new CognitiveLoopAgent(path);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(cognitive.agent, seed, 220);
    const environment = new KeyLockEnvironment({ seed: 1002 });
    const goalId = 'm34-resume-1002';
    const first = new GoalDirectedExecutor(cognitive).execute(environment, { goalId, maxSteps: 2 });
    assert.equal(first.status, 'paused');
    assert.equal(first.steps, 2);
    const savedPosition = first.finalPosition;
    cognitive.close();

    cognitive = new CognitiveLoopAgent(path);
    const resumed = new GoalDirectedExecutor(cognitive).execute(environment, { goalId, maxSteps: 80 });
    assert.ok(resumed.steps >= 2);
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.progress[1].position.x, savedPosition.x);
    assert.equal(resumed.progress[1].position.y, savedPosition.y);
    assert.equal(resumed.progress.at(-1).done, true);
    cognitive.close();
  });
});

test('goal executor rejects reuse of a goal identifier for a different environment', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    const executor = new GoalDirectedExecutor(cognitive);
    executor.execute(new KeyLockEnvironment({ seed: 1003 }), { goalId: 'same-goal', maxSteps: 1 });
    assert.throws(
      () => executor.execute(new KeyLockEnvironment({ seed: 1004 }), { goalId: 'same-goal', maxSteps: 1 }),
      /different environment seed/
    );
    cognitive.close();
  });
});
