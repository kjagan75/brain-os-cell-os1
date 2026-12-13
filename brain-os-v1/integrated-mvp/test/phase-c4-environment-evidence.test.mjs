import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompositionalTask, scoreCompositionalTask, C4_TOPOLOGIES } from '../src/compositional-task-environment.mjs';
import { InterventionEvidenceStore, observeIntervention } from '../src/intervention-evidence-store.mjs';

const program = {
  rules: [
    { objectType: 'key', verb: 'interact', fact: 'mechanism-unlocked', requires: [] },
    { objectType: 'switch', verb: 'activate', fact: 'power-enabled', requires: ['mechanism-unlocked'] }
  ]
};

test('C4.1 generator hides recipe, target selection and prerequisite graph from learner observations', () => {
  const task = createCompositionalTask({ seed: 71, program, distractorsPerRule: 3 });
  const observation = task.observe();
  const serialized = JSON.stringify(observation);
  assert.equal(Object.hasOwn(task, 'program'), false);
  assert.equal(Object.hasOwn(task, 'groundTruth'), false);
  assert.equal(Object.hasOwn(task, 'metadata'), false);
  assert.equal(Object.hasOwn(observation, 'rules'), false);
  assert.equal(Object.hasOwn(observation, 'targetIds'), false);
  assert.equal(Object.hasOwn(observation, 'dependencies'), false);
  assert.equal(serialized.includes('mechanism-unlocked'), false);
  assert.equal(serialized.includes('power-enabled'), false);
  assert.equal(serialized.includes('requires'), false);
  assert.equal(observation.objects.filter(item => item.type === 'key').length, 4);
  assert.equal(observation.objects.filter(item => item.type === 'switch').length, 4);
  assert.ok(observation.objects.every(item => !Object.hasOwn(item, 'isCritical') && !Object.hasOwn(item, 'target')));
});

test('C4.1 environment enforces a genuine multi-step prerequisite rather than a prewritten solution', () => {
  const task = createCompositionalTask({ seed: 72, program, distractorsPerRule: 2 });
  const truth = scoreCompositionalTask(task);
  const [keyId, switchId] = truth.criticalEntityIds;
  const switchFirst = task.step({ entityId: switchId, verb: 'activate' });
  assert.equal(switchFirst.changed, false);
  assert.equal(switchFirst.goalReached, false);
  const key = task.step({ entityId: keyId, verb: 'interact' });
  assert.equal(key.changed, true);
  assert.equal(key.goalReached, false);
  const power = task.step({ entityId: switchId, verb: 'activate' });
  assert.equal(power.changed, true);
  assert.equal(power.goalReached, true);
});

test('C4.1 generator is deterministic for a seed and randomises entity ordering across seeds', () => {
  const a = createCompositionalTask({ seed: 73, program });
  const b = createCompositionalTask({ seed: 73, program });
  const c = createCompositionalTask({ seed: 74, program });
  assert.deepEqual(a.observe(), b.observe());
  assert.notDeepEqual(a.observe().objects.map(x => x.entityId), c.observe().objects.map(x => x.entityId));
});

test('C4.1 provides four distinct graph generators and a genuine two-route topology', () => {
  assert.equal(C4_TOPOLOGIES.length, 4);
  const task = createCompositionalTask({ seed: 75, program, topology: 'branchedTwoRoute' });
  const { start, goal, topology } = task.observe();
  const graph = new Map();
  for (const [a,b] of topology.edges) { if(!graph.has(a))graph.set(a,[]);if(!graph.has(b))graph.set(b,[]);graph.get(a).push(b);graph.get(b).push(a); }
  const paths = [];
  function walk(node, seen, path) {
    if (node === goal) { paths.push(path); return; }
    for (const next of graph.get(node) ?? []) if (!seen.has(next)) { const copy = new Set(seen); copy.add(next); walk(next, copy, [...path,next]); }
  }
  walk(start, new Set([start]), [start]);
  assert.ok(paths.length >= 2, 'branched topology should have at least two valid routes');
});

test('C4.2 evidence interface learns only visible pre/post effects and records ineffective interventions', () => {
  const task = createCompositionalTask({ seed: 76, program, distractorsPerRule: 1 });
  const truth = scoreCompositionalTask(task);
  const store = new InterventionEvidenceStore();
  const [keyId, switchId] = truth.criticalEntityIds;
  const failed = observeIntervention(store, task, { entityId: switchId, verb: 'activate' });
  assert.equal(failed.record.changed, false);
  const succeeded = observeIntervention(store, task, { entityId: keyId, verb: 'interact' });
  assert.equal(succeeded.record.changed, true);
  assert.equal(succeeded.record.changes[0].property, 'activated');
  assert.equal(JSON.stringify(store.snapshot()).includes('mechanism-unlocked'), false);
  assert.equal(JSON.stringify(store.snapshot()).includes('criticalEntityIds'), false);
  const summary = store.summary();
  assert.equal(summary.reduce((n, item) => n + item.attempts, 0), 2);
  assert.equal(summary.reduce((n, item) => n + item.changed, 0), 1);
});

test('C4.2 evidence store can be tested independently using plain observations', () => {
  const before = { objects: [{ entityId: 'x', type: 'switch', state: { activated: false } }] };
  const after = { objects: [{ entityId: 'x', type: 'switch', state: { activated: true } }] };
  const store = new InterventionEvidenceStore();
  const record = store.record({ before, action: { entityId: 'x', verb: 'activate' }, after, outcome: { goalReached: false, steps: 1 } });
  assert.equal(record.changed, true);
  assert.deepEqual(record.changes, [{ entityId: 'x', objectType: 'switch', property: 'activated', from: false, to: true }]);
  assert.equal(store.summary()[0].objectType, 'switch');
});

test('C4.2 evidence persistence and freeze are enforced', () => {
  const store = new InterventionEvidenceStore();
  store.record({
    before: { objects: [{ entityId: 'x', type: 'key', state: { activated: false } }] },
    action: { entityId: 'x', verb: 'interact' },
    after: { objects: [{ entityId: 'x', type: 'key', state: { activated: true } }] },
    outcome: { goalReached: false, steps: 1 }
  });
  const snapshot = store.freeze();
  const restored = InterventionEvidenceStore.restore(snapshot);
  assert.deepEqual(restored.snapshot(), snapshot);
  assert.throws(() => restored.record({
    before: { objects: [{ entityId: 'x', type: 'key', state: { activated: false } }] },
    action: { entityId: 'x', verb: 'interact' },
    after: { objects: [{ entityId: 'x', type: 'key', state: { activated: true } }] }
  }), /frozen/);
});
