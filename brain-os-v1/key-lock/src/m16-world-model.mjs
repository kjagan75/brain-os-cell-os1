import { randomUUID } from 'node:crypto';

const TRUSTED = new Set(['observed', 'validated', 'inferred']);
const STATUSES = new Set(['observed', 'validated', 'inferred', 'hypothesis', 'refuted', 'superseded']);
const ENTITY_KINDS = new Set(['object', 'agent', 'place', 'concept', 'artifact', 'system']);
const ASSERTION_KINDS = new Set(['property', 'relation']);
const iso = (value, label) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError(label + ' must be a valid timestamp');
  return date.toISOString();
};
const required = (value, label) => {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(label + ' must be a non-empty string');
  return value.trim();
};
const jsonValue = value => {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new TypeError('assertion object must be JSON serializable');
  return encoded;
};

/**
 * M16.2 temporal, provenance-bearing world model.
 * Uses the caller's existing SQLite connection: it does not create another database.
 */
export class FoundationalWorldModel {
  constructor(db) {
    if (!db || typeof db.exec !== 'function' || typeof db.prepare !== 'function') {
      throw new TypeError('FoundationalWorldModel requires an existing SQLite DatabaseSync connection');
    }
    this.db = db;
    db.exec(`
      CREATE TABLE IF NOT EXISTS m16_world_entities (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, label TEXT NOT NULL,
        created_at TEXT NOT NULL, source_ref TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS m16_world_assertions (
        id TEXT PRIMARY KEY, subject_id TEXT NOT NULL REFERENCES m16_world_entities(id),
        predicate TEXT NOT NULL, object_json TEXT NOT NULL, object_entity_id TEXT,
        assertion_kind TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT,
        observed_at TEXT NOT NULL, status TEXT NOT NULL, source_ref TEXT NOT NULL,
        confidence REAL NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m16_world_assertions_subject
        ON m16_world_assertions(subject_id, predicate, valid_from, valid_to);
      CREATE TABLE IF NOT EXISTS m16_world_events (
        id TEXT PRIMARY KEY, event_type TEXT NOT NULL, occurred_at TEXT NOT NULL,
        observed_at TEXT NOT NULL, status TEXT NOT NULL, source_ref TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS m16_world_event_participants (
        event_id TEXT NOT NULL REFERENCES m16_world_events(id) ON DELETE CASCADE,
        entity_id TEXT NOT NULL REFERENCES m16_world_entities(id),
        role TEXT NOT NULL,
        PRIMARY KEY(event_id, entity_id, role)
      );
    `);
    this.insertEntity = db.prepare('INSERT INTO m16_world_entities(id,kind,label,created_at,source_ref) VALUES (?,?,?,?,?)');
    this.getEntityStatement = db.prepare('SELECT * FROM m16_world_entities WHERE id=?');
    this.insertAssertion = db.prepare(`INSERT INTO m16_world_assertions
      (id,subject_id,predicate,object_json,object_entity_id,assertion_kind,valid_from,valid_to,observed_at,status,source_ref,confidence)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
    this.insertEvent = db.prepare('INSERT INTO m16_world_events(id,event_type,occurred_at,observed_at,status,source_ref) VALUES (?,?,?,?,?,?)');
    this.insertParticipant = db.prepare('INSERT INTO m16_world_event_participants(event_id,entity_id,role) VALUES (?,?,?)');
  }

  addEntity({ id = randomUUID(), kind, label, createdAt = new Date().toISOString(), sourceRef }) {
    required(id, 'entity.id');
    if (!ENTITY_KINDS.has(kind)) throw new TypeError('unsupported entity kind: ' + kind);
    this.insertEntity.run(id, kind, required(label, 'entity.label'), iso(createdAt, 'createdAt'),
      required(sourceRef, 'entity.sourceRef'));
    return this.getEntity(id);
  }

  getEntity(id) {
    const row = this.getEntityStatement.get(required(id, 'entity id'));
    return row ? Object.freeze({ ...row }) : null;
  }

  assert({ id = randomUUID(), subjectId, predicate, object, objectEntityId = null,
    kind = 'property', validFrom, validTo = null, observedAt = new Date().toISOString(),
    status = 'observed', sourceRef, confidence = 1 }) {
    required(id, 'assertion.id');
    required(subjectId, 'assertion.subjectId');
    required(predicate, 'assertion.predicate');
    if (!ASSERTION_KINDS.has(kind)) throw new TypeError('assertion kind must be property or relation');
    if (!STATUSES.has(status)) throw new TypeError('unsupported epistemic status: ' + status);
    if (!this.getEntity(subjectId)) throw new Error('unknown assertion subject: ' + subjectId);
    if (objectEntityId !== null && !this.getEntity(objectEntityId)) throw new Error('unknown assertion object entity: ' + objectEntityId);
    if (kind === 'relation' && !objectEntityId) throw new TypeError('relation assertions require objectEntityId');
    if (kind === 'property' && objectEntityId) throw new TypeError('property assertions cannot set objectEntityId');
    if (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      throw new RangeError('confidence must be between 0 and 1');
    }
    const observed = iso(observedAt, 'observedAt');
    const from = iso(validFrom ?? observedAt, 'validFrom');
    const to = validTo === null ? null : iso(validTo, 'validTo');
    if (to !== null && to < from) throw new RangeError('validTo must not precede validFrom');
    this.insertAssertion.run(id, subjectId, predicate, jsonValue(object), objectEntityId, kind,
      from, to, observed, status, required(sourceRef, 'assertion.sourceRef'), confidence);
    return Object.freeze({ id, subjectId, predicate, object, objectEntityId, kind,
      validFrom: from, validTo: to, observedAt: observed, status, sourceRef, confidence });
  }

  recordEvent({ id = randomUUID(), eventType, occurredAt, observedAt = new Date().toISOString(),
    status = 'observed', sourceRef, participants = [] }) {
    required(id, 'event.id');
    required(eventType, 'event.eventType');
    if (!STATUSES.has(status)) throw new TypeError('unsupported epistemic status: ' + status);
    if (!Array.isArray(participants)) throw new TypeError('event participants must be an array');
    const occurred = iso(occurredAt, 'occurredAt');
    const observed = iso(observedAt, 'observedAt');
    const source = required(sourceRef, 'event.sourceRef');
    const participantRows = participants.map(item => {
      if (!this.getEntity(item.entityId)) throw new Error('unknown event participant: ' + item.entityId);
      return [id, item.entityId, required(item.role, 'participant.role')];
    });
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.insertEvent.run(id, eventType, occurred, observed, status, source);
      for (const row of participantRows) this.insertParticipant.run(...row);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return Object.freeze({ id, eventType, occurredAt: occurred, observedAt: observed, status, sourceRef: source, participants });
  }

  query({ subjectId = null, predicate = null, asOf = null, includeUntrusted = false } = {}) {
    const clauses = [];
    const params = [];
    if (subjectId !== null) { clauses.push('subject_id=?'); params.push(required(subjectId, 'subjectId')); }
    if (predicate !== null) { clauses.push('predicate=?'); params.push(required(predicate, 'predicate')); }
    if (asOf !== null) {
      const instant = iso(asOf, 'asOf');
      clauses.push('valid_from<=? AND (valid_to IS NULL OR valid_to>=?)');
      params.push(instant, instant);
    }
    if (!includeUntrusted) {
      clauses.push("status IN ('observed','validated','inferred')");
    }
    const sql = 'SELECT * FROM m16_world_assertions' +
      (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '') +
      ' ORDER BY valid_from,id';
    return this.db.prepare(sql).all(...params).map(row => Object.freeze({
      ...row, object: JSON.parse(row.object_json), object_json: undefined
    }));
  }

  queryEvents({ asOf = null, includeUntrusted = false } = {}) {
    const clauses = [];
    const params = [];
    if (asOf !== null) { clauses.push('occurred_at<=?'); params.push(iso(asOf, 'asOf')); }
    if (!includeUntrusted) clauses.push("status IN ('observed','validated','inferred')");
    const rows = this.db.prepare('SELECT * FROM m16_world_events' +
      (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '') + ' ORDER BY occurred_at,id').all(...params);
    const participants = this.db.prepare('SELECT entity_id,role FROM m16_world_event_participants WHERE event_id=? ORDER BY role,entity_id');
    return rows.map(row => Object.freeze({ ...row, participants: participants.all(row.id) }));
  }

  toReasoningFacts() {
    return this.query().map(row => ({
      id: 'world:' + row.id,
      predicate: 'world_assertion',
      args: [row.subject_id, row.predicate, row.object_entity_id ?? jsonValue(row.object)],
      status: row.status,
      confidence: row.confidence,
      sourceRef: row.source_ref
    }));
  }
}
