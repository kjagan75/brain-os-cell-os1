import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CognitiveLoopAgent } from '../src/cognitive-loop.mjs';
import { GoalDirectedExecutor } from '../src/goal-executor.mjs';
import { ResourceDeliveryEnvironment, exploreResourceDelivery } from '../src/resource-delivery.mjs';
import { ResourceDeliveryTaskAdapter } from '../src/task-adapter.mjs';

function withDatabase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m36-'));
  const path = join(dir, 'memory.sqlite');
  try { return run(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

const deliveryGoal = {
  id: 'collect-and-deliver-v1',
  description: 'Collect the parcel and deliver it to the depot.',
  successCondition: { path: 'done', equals: true },
  subgoals: [
    { id: 'collect-parcel', completionCondition: { path: 'hasParcel', equals: true } },
    { id: 'deliver-parcel', completionCondition: { path: 'done', equals: true } }
  ]
};

test('resource-delivery environment exposes the shared task observation/action contract', () => {
  const environment = new ResourceDeliveryEnvironment({ seed: 1 });
  const before = environment.observe();
  assert.equal(before.taskType, 'resource-delivery');
  assert.deepEqual(before.position, { x: 6, y: 6 });
  assert.equal(before.hasParcel, false);
  assert.equal(Object.hasOwn(before, 'hasKey'), false);
  assert.deepEqual(before.legalActions, ['up', 'right', 'down', 'left']);
  const result = environment.step('left');
  assert.equal(result.moved, true);
  assert.deepEqual(result.observation.position, { x: 5, y: 6 });
  assert.equal(result.observation.done, false);
});

test('same cognitive loop and SQLite memory learn, collect and deliver in the second task domain', () => {
  withDatabase(path => {
    const cognitive = new CognitiveLoopAgent(path);
    for (let seed = 1; seed <= 40; seed++) exploreResourceDelivery(cognitive.agent, seed, 180);
    const trainedExperiences = cognitive.store.experienceCount;
    assert.ok(trainedExperiences > 100);

    const environment = new ResourceDeliveryEnvironment({ seed: 9001 });
    const executor = new GoalDirectedExecutor(cognitive);
    const result = executor.execute(environment, {
      goalId: 'resource-delivery-9001',
      maxSteps: 80,
      goalSpec: deliveryGoal,
      taskAdapter: new ResourceDeliveryTaskAdapter()
    });

    assert.equal(result.status, 'completed');
    assert.equal(result.activeSubgoal, 'completed');
    assert.ok(result.progress.some(item => item.subgoal === 'collect-parcel'));
    assert.ok(result.progress.some(item => item.subgoal === 'deliver-parcel'));
    assert.equal(environment.observe().hasParcel, true);
    assert.equal(environment.observe().done, true);
    assert.ok(cognitive.decisionCount > 0);
    assert.equal(cognitive.feedbackSummary.total, cognitive.decisionCount);
    assert.ok(cognitive.store.experienceCount >= trainedExperiences);
    cognitive.close();
  });
});

test('resource-delivery task rejects invalid overlapping locations and unknown actions', () => {
  assert.throws(() => new ResourceDeliveryEnvironment({
    seed: 2, start: { x: 1, y: 1 }, parcel: { x: 1, y: 1 }
  }), /different cells/);
  const environment = new ResourceDeliveryEnvironment({ seed: 3 });
  assert.throws(() => environment.step('pickup'), /unknown action/);
});

test('resource task adapter maps domain state only at the planner boundary', () => {
  const environment = new ResourceDeliveryEnvironment({ seed: 77 });
  const adapter = new ResourceDeliveryTaskAdapter();
  const domainObservation = adapter.observe(environment);
  const plannerObservation = adapter.toPlannerObservation(domainObservation);
  assert.equal(domainObservation.hasParcel, false);
  assert.equal(Object.hasOwn(domainObservation, 'hasKey'), false);
  assert.equal(plannerObservation.hasKey, false);
  assert.deepEqual(adapter.progressState(domainObservation), {
    position: { x: 6, y: 6 }, carrying: false, complete: false
  });
  const learningEnvironment = adapter.toLearningEnvironment(environment);
  assert.equal(learningEnvironment.observe().hasKey, false);
  assert.equal(Object.hasOwn(environment.observe(), 'hasKey'), false);
});
