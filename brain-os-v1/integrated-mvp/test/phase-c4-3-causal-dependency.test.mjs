import test from 'node:test';
import assert from 'node:assert/strict';
import { CausalDependencyLearner } from '../src/causal-dependency-learner.mjs';
import { InterventionEvidenceStore } from '../src/intervention-evidence-store.mjs';

function evidence({ episodeId, actionType, verb, targetId = 'target', targetState = { activated: false }, context, changes = [] }) {
  return {
    id: episodeId + '-' + actionType + '-' + verb,
    episodeId, objectType: actionType, entityId: targetId, verb, targetState,
    context: context.map(item => ({ entityId: item.entityId, type: item.type, state: { ...item.state } })),
    changes: changes.map(change => ({ ...change })), changed: changes.length > 0
  };
}

test('C4.3 discovers a prerequisite and its enabling action from matched interventions', () => {
  const learner = new CausalDependencyLearner({ minEpisodesPerCell: 3, maxConjunctionSize: 2 });
  for (let i=0;i<3;i++) {
    learner.ingest([evidence({
      episodeId: 'key-' + i, actionType: 'key', verb: 'interact', targetId: 'key-1',
      context: [{ entityId: 'key-1', type: 'key', state: { activated: false } }, { entityId: 'switch-1', type: 'switch', state: { activated: false } }],
      changes: [{ entityId: 'key-1', objectType: 'key', property: 'activated', from: false, to: true }]
    })]);
    learner.ingest([
      evidence({ episodeId: 'off-' + i, actionType: 'switch', verb: 'activate', targetId: 'switch-1',
        context: [{ entityId: 'key-1', type: 'key', state: { activated: false } }, { entityId: 'switch-1', type: 'switch', state: { activated: false } }] }),
      evidence({ episodeId: 'on-' + i, actionType: 'switch', verb: 'activate', targetId: 'switch-1',
        context: [{ entityId: 'key-1', type: 'key', state: { activated: true } }, { entityId: 'switch-1', type: 'switch', state: { activated: false } }],
        changes: [{ entityId: 'switch-1', objectType: 'switch', property: 'activated', from: false, to: true }] })
    ]);
  }
  const model = learner.infer();
  const dependency = model.dependencies.find(item => item.action.objectType === 'switch' && item.action.verb === 'activate');
  assert.ok(dependency, 'switch activation should have a learned prerequisite');
  assert.deepEqual(dependency.conditions.map(item => item.feature), ['key.activated']);
  assert.ok(dependency.enablingActions.some(item => item.action === 'key|interact'));
  assert.equal(dependency.matchedCells, 2);
});

test('C4.3 learns a conjunction only when both conditions are jointly necessary', () => {
  const learner = new CausalDependencyLearner({ minEpisodesPerCell: 3, maxConjunctionSize: 2 });
  for (let i=0;i<3;i++) for (const a of [false,true]) for (const b of [false,true]) {
    const changes = a && b ? [{ entityId: 'gate-1', objectType: 'gate', property: 'open', from: false, to: true }] : [];
    learner.ingest([evidence({
      episodeId: 'and-' + i + '-' + Number(a) + Number(b), actionType: 'lever', verb: 'pull',
      targetId: 'lever-1', context: [
        { entityId: 'key-1', type: 'key', state: { ready: a } },
        { entityId: 'switch-1', type: 'switch', state: { powered: b } },
        { entityId: 'lever-1', type: 'lever', state: { pulled: false } }
      ], changes
    })]);
  }
  const model = learner.infer();
  const dependency = model.dependencies.find(item => item.action.objectType === 'lever' && item.action.verb === 'pull');
  assert.ok(dependency, 'a two-condition dependency should be discovered');
  assert.equal(dependency.conditions.length, 2);
  assert.deepEqual(dependency.conditions.map(item => item.feature), ['key.ready','switch.powered']);
  assert.equal(dependency.matchedCells, 4);
});

test('C4.3 retains reversible effects in both directions', () => {
  const learner = new CausalDependencyLearner();
  learner.ingest([
    evidence({ episodeId: 'occupy', actionType: 'pressure-plate', verb: 'occupy', targetId: 'plate-1',
      context: [{ entityId: 'plate-1', type: 'pressure-plate', state: { occupied: false } }],
      changes: [{ entityId: 'door-1', objectType: 'door', property: 'open', from: false, to: true }] }),
    evidence({ episodeId: 'leave', actionType: 'pressure-plate', verb: 'leave', targetId: 'plate-1',
      context: [{ entityId: 'plate-1', type: 'pressure-plate', state: { occupied: true } }],
      changes: [{ entityId: 'door-1', objectType: 'door', property: 'open', from: true, to: false }] })
  ]);
  const effects = learner.infer().effects.filter(item => item.objectType === 'door' && item.property === 'open');
  assert.ok(effects.some(item => item.from === false && item.to === true));
  assert.ok(effects.some(item => item.from === true && item.to === false));
});

test('C4.3 rejects perfectly correlated features without independent matched contrasts', () => {
  const learner = new CausalDependencyLearner({ minEpisodesPerCell: 2, maxConjunctionSize: 2 });
  for (let i=0;i<3;i++) for (const value of [false,true]) {
    learner.ingest([evidence({
      episodeId: 'confounded-' + i + '-' + Number(value), actionType: 'switch', verb: 'activate',
      targetId: 'switch-1', context: [
        { entityId: 'key-1', type: 'key', state: { ready: value } },
        { entityId: 'room-1', type: 'room', state: { safe: value } },
        { entityId: 'switch-1', type: 'switch', state: { activated: false } }
      ],
      changes: value ? [{ entityId: 'switch-1', objectType: 'switch', property: 'activated', from: false, to: true }] : []
    })]);
  }
  assert.equal(learner.infer().dependencies.length, 0);
});

test('C4.3 freeze, snapshot and restore preserve the learned model and reject writes', () => {
  const learner = new CausalDependencyLearner();
  learner.ingest([evidence({ episodeId: 'one', actionType: 'key', verb: 'interact',
    context: [{ entityId: 'key-1', type: 'key', state: { ready: false } }],
    changes: [{ entityId: 'key-1', objectType: 'key', property: 'ready', from: false, to: true }] })]);
  const frozen = learner.freeze();
  const restored = CausalDependencyLearner.restore(frozen);
  assert.deepEqual(restored.infer(), frozen.model);
  assert.throws(() => restored.ingest([]), /frozen/);
});

test('C4.3 evidence store captures visible context and episode identity', () => {
  const store = new InterventionEvidenceStore();
  const before = { objects: [
    { entityId: 'k', type: 'key', state: { activated: true } },
    { entityId: 's', type: 'switch', state: { activated: false } }
  ] };
  const after = { objects: [
    { entityId: 'k', type: 'key', state: { activated: true } },
    { entityId: 's', type: 'switch', state: { activated: true } }
  ] };
  const record = store.record({ before, action: { entityId: 's', verb: 'activate' }, after, outcome: { episodeId: 'ep-1' } });
  assert.equal(record.episodeId, 'ep-1');
  assert.equal(record.context.length, 2);
  assert.equal(record.targetState.activated, false);
});
