import { DatabaseSync } from 'node:sqlite';
import { FoundationalWorldModel } from './m16-world-model.mjs';

export function buildM16WorldModel(databasePath, learnedEvidence) {
  const db = new DatabaseSync(databasePath);
  try {
    const world = new FoundationalWorldModel(db);
    world.addEntity({ id: 'm16:agent', kind: 'agent', label: 'BRAIN-OS learner',
      sourceRef: 'fkm:core-entities-v1' });
    world.addEntity({ id: 'm16:conveyor', kind: 'object', label: 'Conveyor tile',
      sourceRef: 'fkm:core-entities-v1' });
    const prediction = learnedEvidence?.learnedConveyorPrediction;
    if (!prediction?.supported) throw new Error('world model requires supported learned evidence');
    world.assert({
      id: 'm16:conveyor-displacement', subjectId: 'm16:conveyor',
      predicate: 'observed_displacement',
      object: { action: 'right', deltaX: prediction.deltaX, deltaY: prediction.deltaY },
      sourceRef: learnedEvidence.source, status: 'observed',
      observedAt: '2026-01-01T00:00:00.000Z'
    });
    world.recordEvent({
      id: 'm16:transition-observation-event', eventType: 'transition_observed',
      occurredAt: '2026-01-01T00:00:00.000Z', observedAt: '2026-01-01T00:00:00.000Z',
      sourceRef: learnedEvidence.source,
      participants: [{ entityId: 'm16:agent', role: 'observer' }, { entityId: 'm16:conveyor', role: 'target' }]
    });
    return { facts: world.toReasoningFacts(), events: world.queryEvents(), assertions: world.query() };
  } finally { db.close(); }
}
