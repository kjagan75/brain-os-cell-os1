const clone = value => JSON.parse(JSON.stringify(value));

function indexObjects(observation) {
  return new Map((observation?.objects ?? []).map(object => [object.entityId, object]));
}

function visibleDiff(before, after) {
  const a = indexObjects(before), b = indexObjects(after), changes = [];
  for (const [id, prior] of a) {
    const next = b.get(id);
    if (!next) continue;
    const keys = new Set([...Object.keys(prior.state ?? {}), ...Object.keys(next.state ?? {})]);
    for (const key of keys) {
      const from = prior.state?.[key] ?? null, to = next.state?.[key] ?? null;
      if (JSON.stringify(from) !== JSON.stringify(to)) changes.push({ entityId: id, objectType: prior.type, property: key, from, to });
    }
  }
  return changes;
}

export class InterventionEvidenceStore {
  constructor(snapshot = null) {
    this.records = clone(snapshot?.records ?? []);
    this.frozen = Boolean(snapshot?.frozen);
    this.nextId = snapshot?.nextId ?? 1;
  }

  record({ before, action, after, outcome }) {
    if (this.frozen) throw new Error('Evidence store is frozen');
    if (!before || !after || !action || typeof action.entityId !== 'string' || typeof action.verb !== 'string') throw new TypeError('A complete observed intervention is required');
    const objects = indexObjects(before);
    const object = objects.get(action.entityId);
    if (!object) throw new Error('Action target must be present in the pre-intervention observation');
    const changes = visibleDiff(before, after);
    const record = {
      id: this.nextId++,
      episodeId: outcome?.episodeId ?? null,
      objectType: object.type,
      entityId: action.entityId,
      targetNode: Number.isInteger(object.node) ? object.node : null,
      verb: action.verb,
      targetState: clone(object.state ?? {}),
      context: [...objects.values()].map(item => ({ entityId: item.entityId, type: item.type, node: Number.isInteger(item.node) ? item.node : null, state: clone(item.state ?? {}) })),
      changes,
      changed: changes.length > 0,
      goalObserved: outcome?.goalReached === true,
      step: Number.isInteger(outcome?.steps) ? outcome.steps : null
    };
    this.records.push(record);
    return clone(record);
  }

  summary() {
    const groups = new Map();
    for (const record of this.records) {
      const key = record.objectType + '|' + record.verb;
      if (!groups.has(key)) groups.set(key, { objectType: record.objectType, verb: record.verb, attempts: 0, changed: 0, noChange: 0, goalObserved: 0, effects: new Map() });
      const group = groups.get(key);
      group.attempts++;
      if (record.changed) group.changed++; else group.noChange++;
      if (record.goalObserved) group.goalObserved++;
      for (const change of record.changes) {
        const effect = change.property + ':' + JSON.stringify(change.from) + '->' + JSON.stringify(change.to);
        group.effects.set(effect, (group.effects.get(effect) ?? 0) + 1);
      }
    }
    return [...groups.values()].map(group => ({
      objectType: group.objectType, verb: group.verb, attempts: group.attempts,
      changed: group.changed, noChange: group.noChange, goalObserved: group.goalObserved,
      observedEffects: [...group.effects].map(([effect, count]) => ({ effect, count }))
    })).sort((a,b) => (a.objectType + a.verb).localeCompare(b.objectType + b.verb));
  }

  freeze() { this.frozen = true; return this.snapshot(); }
  snapshot() { return { schemaVersion: 3, frozen: this.frozen, nextId: this.nextId, records: clone(this.records) }; }
  static restore(snapshot) {
    if (![1,2,3].includes(snapshot?.schemaVersion) || !Array.isArray(snapshot.records)) throw new TypeError('Invalid intervention evidence snapshot');
    return new InterventionEvidenceStore(snapshot);
  }
}

// One-step, evidence-only learner interface. It does not expose the task's latent program.
export function observeIntervention(store, task, action, metadata = {}) {
  const before = task.observe();
  const outcome = task.step(action);
  const record = store.record({ before, action, after: outcome.observation, outcome: { ...outcome, ...metadata } });
  return { observation: outcome.observation, record, goalReached: outcome.goalReached };
}
