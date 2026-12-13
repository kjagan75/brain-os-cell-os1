import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompositionalTask } from '../src/compositional-task-environment.mjs';
import { InterventionEvidenceStore, observeIntervention } from '../src/intervention-evidence-store.mjs';
import { CausalDependencyLearner } from '../src/causal-dependency-learner.mjs';

const program = { rules: [
  { objectType: 'key', verb: 'interact', fact: 'unlocked', requires: [] },
  { objectType: 'switch', verb: 'activate', fact: 'powered', requires: ['unlocked'] }
] };

function collectEpisode(store, seed, episodeId) {
  const task = createCompositionalTask({ seed, program, distractorsPerRule: 3, topology: 'branchedTwoRoute' });
  const observation = task.observe();
  assert.equal(JSON.stringify(observation).includes('unlocked'), false);
  assert.equal(JSON.stringify(observation).includes('requires'), false);
  const switches = observation.objects.filter(object => object.type === 'switch');
  const keys = observation.objects.filter(object => object.type === 'key');
  for (const candidate of switches) observeIntervention(store, task, { entityId: candidate.entityId, verb: 'activate' }, { episodeId });
  let keyActivated = false;
  for (const candidate of keys) {
    const result = observeIntervention(store, task, { entityId: candidate.entityId, verb: 'interact' }, { episodeId });
    if (result.record.changed) { keyActivated = true; break; }
  }
  assert.equal(keyActivated, true, 'generic key probing should discover one effective key');
  let goalReached = false;
  for (const candidate of switches) {
    const result = observeIntervention(store, task, { entityId: candidate.entityId, verb: 'activate' }, { episodeId });
    if (result.goalReached) { goalReached = true; break; }
  }
  assert.equal(goalReached, true, 'retrying switches after key activation should complete the task');
}

test('C.4.3 discovers the key-before-switch dependency from actual hidden-program interventions', () => {
  const store = new InterventionEvidenceStore();
  for (let episode=0; episode<8; episode++) collectEpisode(store, 404, 'train-' + episode);
  const learner = new CausalDependencyLearner({ minEpisodesPerCell: 3, maxConjunctionSize: 2 });
  learner.ingest(store.snapshot().records);
  const model = learner.infer();
  const dependency = model.dependencies.find(item => item.action.objectType === 'switch' && item.action.verb === 'activate' && item.conditions.some(condition => condition.feature === 'key.activated'));
  assert.ok(dependency, 'the actual environment evidence should identify key activation as a switch prerequisite');
  assert.ok(dependency.enablingActions.some(item => item.action === 'key|interact'));
  assert.ok(dependency.supportEpisodes >= 3);
  assert.ok(model.evidenceRecords > 0);
});

test('C.4.3 refuses to infer a prerequisite from a task with no matched pre/post context', () => {
  const store = new InterventionEvidenceStore();
  const task = createCompositionalTask({ seed: 405, program, distractorsPerRule: 2 });
  const switches = task.observe().objects.filter(object => object.type === 'switch');
  observeIntervention(store, task, { entityId: switches[0].entityId, verb: 'activate' }, { episodeId: 'single' });
  const learner = new CausalDependencyLearner({ minEpisodesPerCell: 3 });
  learner.ingest(store.snapshot().records);
  assert.equal(learner.infer().dependencies.length, 0);
});
