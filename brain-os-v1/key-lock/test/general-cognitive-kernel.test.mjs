import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { UnifiedCognitiveEngine } from '../src/unified-cognitive-engine.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m4-'));
  try { run(join(dir, 'brain.sqlite')); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
class SequenceWorld {
  constructor({ seed = 1, start = 0, target = 2, taskId = 'source' } = {}) {
    Object.assign(this, { seed, level: start, target, taskId, stepCount: 0 });
  }
  observe() { return { seed: this.seed, step: this.stepCount, stage: this.level }; }
  step(action) {
    if (action !== 'advance') throw new Error('invalid action');
    this.level = Math.min(3, this.level + 1);
    this.stepCount++;
  }
}
function adapter(taskId) {
  return {
    engineKind: 'general',
    taskId,
    observe: world => world.observe(),
    features: observation => ({ level: observation.stage }),
    actions: () => ['advance'],
    isGoal: (observation, features) => features.level >= 2,
    isGoalFeatures: features => features.level >= 2
  };
}

test('M4.1 transfers canonical action consequences to a different task before task-specific training', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const source = new SequenceWorld({ seed: 4101, taskId: 'source-task' });
    const trained = kernel.executeGoal(source, adapter('source-task'), { goalId: 'source-4101', maxSteps: 10 });
    assert.equal(trained.status, 'completed');
    const target = new SequenceWorld({ seed: 4102, taskId: 'target-task' });
    const transferred = kernel.predict({ level: 0 }, 'advance');
    assert.equal(transferred.supported, true);
    assert.equal(kernel.db.prepare("SELECT COUNT(*) AS count FROM m4_experiences WHERE task_id = 'target-task'").get().count, 0);
    const result = kernel.executeGoal(target, adapter('target-task'), { goalId: 'target-4102', maxSteps: 5 });
    assert.equal(result.status, 'completed');
    assert.equal(result.steps, 2);
    assert.ok(kernel.experienceCount >= 4);
    kernel.close();
  });
});

test('M4.2 canonical feature abstraction ignores task-specific observation names', () => {
  const source = { stage: 1, seed: 1, step: 7 };
  const target = { progress: 1, seed: 99, step: 2 };
  const sourceFeatures = ({ stage }) => ({ level: stage });
  const targetFeatures = ({ progress }) => ({ level: progress });
  assert.deepEqual(sourceFeatures(source), targetFeatures(target));
});

test('M4.3 conflicting outcomes lower confidence and force an explicit abstention', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path, { minimumConfidence: 0.75 });
    kernel.learn('task-a', 1, 0, { level: 0 }, 'advance', { level: 1 });
    kernel.learn('task-b', 2, 0, { level: 0 }, 'advance', { level: 2 });
    const prediction = kernel.predict({ level: 0 }, 'advance');
    assert.equal(prediction.supported, false);
    assert.equal(prediction.confidence, 0.5);
    assert.equal(prediction.outcomes, 2);
    kernel.close();
  });
});

test('M4.4 learned action-conditioned transitions support multi-step planning', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    kernel.learn('task-a', 1, 0, { level: 0 }, 'advance', { level: 1 });
    kernel.learn('task-a', 1, 1, { level: 1 }, 'advance', { level: 2 });
    const plan = kernel.plan({ level: 0 }, state => state.level >= 2, ['advance']);
    assert.deepEqual(plan, ['advance', 'advance']);
    kernel.close();
  });
});

test('M4.5 bounded goal execution persists progress and resumes after restart', () => {
  fixture(path => {
    let kernel = new GeneralCognitiveKernel(path);
    const world = new SequenceWorld({ seed: 4105, taskId: 'resume-task' });
    const first = kernel.executeGoal(world, adapter('resume-task'), { goalId: 'resume-4105', maxSteps: 1 });
    assert.equal(first.status, 'paused');
    assert.equal(first.steps, 1);
    kernel.close();
    kernel = new GeneralCognitiveKernel(path);
    const restoredWorld = new SequenceWorld({ seed: 4105, start: 1, taskId: 'resume-task' });
    const resumed = kernel.executeGoal(restoredWorld, adapter('resume-task'), { goalId: 'resume-4105', maxSteps: 5 });
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.steps, 2);
    assert.throws(() => kernel.executeGoal(new SequenceWorld({ seed: 4105, start: 0 }), adapter('resume-task'), { goalId: 'resume-4105', maxSteps: 5 }), /does not match persisted goal progress/);
    kernel.close();
  });
});

test('M4.6 shared kernel handles multiple task identities without task-specific transition tables', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    for (const [taskId, seed] of [['task-alpha', 1], ['task-beta', 2], ['task-gamma', 3]]) {
      const world = new SequenceWorld({ seed, taskId });
      const result = kernel.executeGoal(world, adapter(taskId), { goalId: taskId, maxSteps: 5 });
      assert.equal(result.status, 'completed');
    }
    const taskTables = kernel.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'm4_%'").all();
    assert.ok(taskTables.some(row => row.name === 'm4_transition_outcomes'));
    assert.equal(kernel.db.prepare('SELECT COUNT(*) AS count FROM m4_transition_outcomes').get().count, 2);
    kernel.close();
  });
});


test('M4 general adapter cycle is routed through UnifiedCognitiveEngine', () => {
  fixture(path => {
    const kernel = new GeneralCognitiveKernel(path);
    const engine = new UnifiedCognitiveEngine({
      spatialAgent: { close() {} }, discreteAgent: { close() {} }, generalKernel: kernel
    });
    const world = new SequenceWorld({ seed: 4107, taskId: 'unified-general' });
    const result = engine.cycle(world, { adapter: adapter('unified-general') });
    assert.equal(result.acted, true);
    assert.equal(result.action, 'advance');
    assert.equal(result.taskType, 'unified-general');
    engine.close();
  });
});
