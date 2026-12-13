import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompositionalTask } from '../src/compositional-task-environment.mjs';
import { InterventionEvidenceStore, observeIntervention } from '../src/intervention-evidence-store.mjs';
import { CausalDependencyLearner } from '../src/causal-dependency-learner.mjs';
import { CompositionalPlanner, executeCompositionalPlan } from '../src/compositional-planner.mjs';

const program = { rules: [
  { objectType: 'key', verb: 'interact', fact: 'unlocked', requires: [] },
  { objectType: 'switch', verb: 'activate', fact: 'powered', requires: ['unlocked'] },
  { objectType: 'lever', verb: 'pull', fact: 'door-open', requires: ['powered'] }
] };

function collect(store, seed, episodeId) {
  const task = createCompositionalTask({ seed, program, distractorsPerRule: 3, topology: 'branchedTwoRoute' });
  let observation = task.observe();
  const candidates = type => observation.objects.filter(object => object.type === type);
  for (const type of ['switch','lever']) {
    for (const object of candidates(type)) observeIntervention(store, task, { entityId: object.entityId, verb: type === 'switch' ? 'activate' : 'pull' }, { episodeId });
  }
  for (const object of candidates('key')) {
    const result = observeIntervention(store, task, { entityId: object.entityId, verb: 'interact' }, { episodeId });
    if (result.record.changed) break;
  }
  for (const object of candidates('lever')) observeIntervention(store, task, { entityId: object.entityId, verb: 'pull' }, { episodeId });
  for (const object of candidates('switch')) {
    const result = observeIntervention(store, task, { entityId: object.entityId, verb: 'activate' }, { episodeId });
    if (result.record.changed) break;
  }
  for (const object of candidates('lever')) {
    const result = observeIntervention(store, task, { entityId: object.entityId, verb: 'pull' }, { episodeId });
    if (result.goalReached) break;
  }
}

test('C.4.4 plans and solves a three-rule dependency chain on a held-out layout', () => {
  const store = new InterventionEvidenceStore();
  for (let i=0;i<8;i++) collect(store, 811, 'episode-' + i);
  const learner = new CausalDependencyLearner({ minEpisodesPerCell: 3, maxConjunctionSize: 2 });
  learner.ingest(store.snapshot().records);
  const model = learner.infer();
  const planner = new CompositionalPlanner(model);
  const task = createCompositionalTask({ seed: 912, program, distractorsPerRule: 3, topology: 'conditionalBridge' });
  const plan = planner.plan(task.observe());
  assert.equal(plan.status, 'planned');
  assert.deepEqual(plan.actions.map(action => action.objectType), ['key','switch','lever']);
  const result = executeCompositionalPlan(task, task.observe(), plan, { maxActions: 12 });
  assert.equal(result.success, true);
  assert.ok(result.actionsTaken <= 12);
});
