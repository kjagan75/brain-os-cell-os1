import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GenericCognitiveAgent, ResourceManagementEnvironment, runResourceManagementEpisode } from '../src/resource-management.mjs';
function withDatabase(run) {
  const directory = mkdtempSync(join(tmpdir(), 'brain-os-m38-'));
  try { run(join(directory, 'brain.sqlite')); } finally { rmSync(directory, { recursive: true, force: true }); }
}
test('resource-management task exposes numeric resources and rejects invalid actions', () => {
  const env = new ResourceManagementEnvironment({ seed: 1 });
  assert.equal(env.observe().energy, 4);
  assert.throws(() => env.step('move-north'), /unknown action/);
});
test('generic cognition learns and plans across non-spatial resource states', () => {
  withDatabase(path => {
    const agent = new GenericCognitiveAgent(path), env = new ResourceManagementEnvironment({ seed: 42 });
    const report = runResourceManagementEpisode(agent, env);
    assert.equal(report.success, true); assert.equal(report.delivered, 2);
    assert.ok(report.learnedTransitions >= 4); assert.ok(report.experiences >= 4);
    agent.close();
  });
});

test('learned transition graph plans a multi-step resource goal on a fresh episode', () => {
  withDatabase(path => {
    const agent = new GenericCognitiveAgent(path);
    const training = new ResourceManagementEnvironment({ seed: 51 });
    for (const action of ['gather', 'craft', 'rest', 'deliver', 'rest', 'gather', 'craft', 'rest', 'deliver']) {
      const before = training.observe();
      training.step(action);
      agent.learnFromOutcome(training.taskType, training.seed, before, action, training.observe());
    }
    const evaluation = new ResourceManagementEnvironment({ seed: 52 });
    const first = agent.cycle(evaluation);
    assert.equal(first.planned, true);
    assert.equal(first.action, 'gather');
    while (!evaluation.done) {
      const result = agent.cycle(evaluation);
      assert.equal(result.acted, true);
      assert.equal(result.planned, true);
    }
    assert.equal(evaluation.delivered, 2);
    agent.close();
  });
});

test('generic transition model and episodic experience survive restart', () => {
  withDatabase(path => {
    const first = new GenericCognitiveAgent(path), env = new ResourceManagementEnvironment({ seed: 7 });
    const initial = env.observe();
    for (let i = 0; i < 4; i++) first.cycle(env);
    const transitions = first.learnedTransitionCount, experiences = first.experienceCount;
    first.close();
    const restarted = new GenericCognitiveAgent(path);
    assert.equal(restarted.learnedTransitionCount, transitions);
    assert.equal(restarted.experienceCount, experiences);
    assert.ok(restarted.predict(initial, 'gather'));
    restarted.close();
  });
});
test('agent stops at the goal and never acts after completion', () => {
  withDatabase(path => {
    const agent = new GenericCognitiveAgent(path), env = new ResourceManagementEnvironment({ seed: 9, delivered: 2 });
    const result = agent.cycle(env);
    assert.equal(result.acted, false); assert.equal(result.stopReason, 'goal-reached'); agent.close();
  });
});
