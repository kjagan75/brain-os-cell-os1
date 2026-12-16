import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { FoundationalWorldModel } from './m16-world-model.mjs';

function fixture() {
  const db = new DatabaseSync(':memory:');
  const world = new FoundationalWorldModel(db);
  world.addEntity({ id: 'agent-1', kind: 'agent', label: 'Learner', sourceRef: 'seed:fkm-v1' });
  world.addEntity({ id: 'tile-1', kind: 'object', label: 'Conveyor tile', sourceRef: 'seed:fkm-v1' });
  return { db, world };
}

test('M16.2 stores typed entities and provenance-bearing property/relation assertions', () => {
  const { db, world } = fixture();
  try {
    world.assert({ id: 'a1', subjectId: 'tile-1', predicate: 'displacement',
      object: { dx: 2, dy: 0 }, sourceRef: 'experiment:m13', observedAt: '2026-01-01T00:00:00Z' });
    world.assert({ id: 'a2', subjectId: 'agent-1', predicate: 'interacts_with',
      object: 'tile-1', objectEntityId: 'tile-1', kind: 'relation',
      sourceRef: 'observation:1', observedAt: '2026-01-01T00:00:01Z' });
    const facts = world.query({ subjectId: 'tile-1' });
    assert.equal(facts.length, 1);
    assert.deepEqual(facts[0].object, { dx: 2, dy: 0 });
    assert.equal(facts[0].source_ref, 'experiment:m13');
    assert.equal(world.toReasoningFacts()[0].predicate, 'world_assertion');
  } finally { db.close(); }
});

test('M16.2 excludes hypotheses by default and supports temporal validity queries', () => {
  const { db, world } = fixture();
  try {
    world.assert({ id: 'past', subjectId: 'tile-1', predicate: 'surface',
      object: 'rough', validFrom: '2025-01-01T00:00:00Z', validTo: '2025-12-31T23:59:59Z',
      observedAt: '2025-01-01T00:00:00Z', sourceRef: 'sensor:1' });
    world.assert({ id: 'future', subjectId: 'tile-1', predicate: 'surface',
      object: 'smooth', validFrom: '2026-01-01T00:00:00Z',
      observedAt: '2026-01-01T00:00:00Z', sourceRef: 'sensor:2', status: 'hypothesis' });
    assert.equal(world.query({ asOf: '2025-06-01T00:00:00Z' }).length, 1);
    assert.equal(world.query().length, 1);
    assert.equal(world.query({ includeUntrusted: true }).length, 2);
  } finally { db.close(); }
});

test('M16.2 records events and participants atomically', () => {
  const { db, world } = fixture();
  try {
    const event = world.recordEvent({ id: 'event-1', eventType: 'entered',
      occurredAt: '2026-01-01T00:00:00Z', observedAt: '2026-01-01T00:00:01Z',
      sourceRef: 'sim:episode-1', participants: [
        { entityId: 'agent-1', role: 'actor' }, { entityId: 'tile-1', role: 'target' }
      ] });
    assert.equal(event.id, 'event-1');
    assert.equal(world.queryEvents().length, 1);
    assert.equal(world.queryEvents()[0].participants.length, 2);
    assert.throws(() => world.recordEvent({ eventType: 'invalid',
      occurredAt: '2026-01-01T00:00:00Z', sourceRef: 'sim:bad',
      participants: [{ entityId: 'missing', role: 'actor' }] }), /unknown event participant/);
  } finally { db.close(); }
});

test('M16.2 rejects invalid temporal intervals and unknown entities', () => {
  const { db, world } = fixture();
  try {
    assert.throws(() => world.assert({ subjectId: 'missing', predicate: 'p',
      object: 1, sourceRef: 'test' }), /unknown assertion subject/);
    assert.throws(() => world.assert({ subjectId: 'tile-1', predicate: 'p',
      object: 1, validFrom: '2026-02-01T00:00:00Z', validTo: '2026-01-01T00:00:00Z',
      sourceRef: 'test' }), /validTo must not precede validFrom/);
    assert.throws(() => world.assert({ subjectId: 'tile-1', predicate: 'p',
      object: 1, status: 'invented', sourceRef: 'test' }), /unsupported epistemic status/);
  } finally { db.close(); }
});
