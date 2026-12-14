import { createHash } from 'node:crypto';

const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));
const metadata = new Set(['seed', 'step', 'episode', 'episodeId', 'taskId', 'timestamp', 'time']);

function flatten(value, prefix = '', output = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    if (prefix) output[prefix] = value;
    return output;
  }
  for (const [key, child] of Object.entries(value)) {
    if (metadata.has(key)) continue;
    const path = prefix ? prefix + '.' + key : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) flatten(child, path, output);
    else if (['boolean', 'number', 'string'].includes(typeof child)) output[path] = child;
  }
  return output;
}

function direction(before, after) {
  if (typeof before !== typeof after) return null;
  if (typeof before === 'boolean' && before !== after) return after ? 'boolean:enable' : 'boolean:disable';
  if (typeof before === 'number' && after !== before) return after > before ? 'number:increase' : 'number:decrease';
  if (typeof before === 'string' && after !== before) return 'category:change';
  return null;
}

/**
 * M9 discovers reusable feature roles and action-effect identities from
 * observed transitions. Ambiguous feature alignments deliberately stay local.
 */
export class RepresentationDiscovery {
  constructor(kernel, { minimumProfileEvidence = 1 } = {}) {
    if (!kernel?.db) throw new TypeError('An open GeneralCognitiveKernel is required');
    if (!Number.isInteger(minimumProfileEvidence) || minimumProfileEvidence < 1) {
      throw new RangeError('minimumProfileEvidence must be a positive integer');
    }
    this.db = kernel.db;
    this.minimumProfileEvidence = minimumProfileEvidence;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m9_feature_roles (
        task_id TEXT NOT NULL, feature_path TEXT NOT NULL, role TEXT NOT NULL,
        ambiguous INTEGER NOT NULL DEFAULT 0, evidence INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY(task_id, feature_path)
      );
      CREATE TABLE IF NOT EXISTS m9_action_profiles (
        task_id TEXT NOT NULL, local_action TEXT NOT NULL, operator TEXT,
        signature TEXT NOT NULL, ambiguous INTEGER NOT NULL DEFAULT 0,
        evidence INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY(task_id, local_action)
      );
      CREATE TABLE IF NOT EXISTS m9_operator_profiles (
        operator TEXT PRIMARY KEY, signature TEXT NOT NULL, evidence INTEGER NOT NULL,
        source_tasks_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m9_feature_role ON m9_feature_roles(task_id, role);
    `);
  }

  validateBase(adapter) {
    for (const method of ['observe', 'actions', 'actionPolicy', 'isGoal']) {
      if (typeof adapter?.[method] !== 'function') throw new TypeError('base adapter.' + method + ' is required');
    }
    if (typeof adapter.taskId !== 'string' || !adapter.taskId.trim()) throw new TypeError('base adapter.taskId is required');
  }

  concepts(taskId, observation) {
    const rows = this.db.prepare(`SELECT feature_path, role, ambiguous
      FROM m9_feature_roles WHERE task_id = ? ORDER BY feature_path`).all(taskId);
    const features = flatten(observation);
    const result = {};
    for (const row of rows) {
      if (!(row.feature_path in features)) continue;
      const key = row.ambiguous ? 'local:' + taskId + ':' + row.feature_path : row.role;
      result[key] = features[row.feature_path];
    }
    return stable(result);
  }

  operatorFor(taskId, action) {
    const row = this.db.prepare(`SELECT operator, ambiguous, evidence
      FROM m9_action_profiles WHERE task_id = ? AND local_action = ?`)
      .get(taskId, String(action));
    if (!row || row.ambiguous || !row.operator || row.evidence < this.minimumProfileEvidence) return null;
    return row.operator;
  }

  learnTransition(taskId, action, beforeObservation, afterObservation) {
    if (!taskId || action === undefined || action === null) throw new TypeError('taskId and action are required');
    const before = flatten(beforeObservation);
    const after = flatten(afterObservation);
    const changes = [];
    for (const [path, oldValue] of Object.entries(before)) {
      if (!(path in after)) continue;
      const role = direction(oldValue, after[path]);
      if (role) changes.push({ path, role, before: oldValue, after: after[path] });
    }
    const roleCounts = new Map();
    for (const item of changes) roleCounts.set(item.role, (roleCounts.get(item.role) ?? 0) + 1);

    for (const item of changes) {
      const prior = this.db.prepare(`SELECT role, ambiguous FROM m9_feature_roles
        WHERE task_id = ? AND feature_path = ?`).get(taskId, item.path);
      const collision = roleCounts.get(item.role) > 1;
      const conflict = prior && prior.role !== item.role;
      const ambiguous = collision || conflict || Boolean(prior?.ambiguous);
      const assigned = ambiguous ? 'local:' + taskId + ':' + item.path : item.role;
      this.db.prepare(`INSERT INTO m9_feature_roles
        (task_id, feature_path, role, ambiguous, evidence)
        VALUES (?, ?, ?, ?, 1)
        ON CONFLICT(task_id, feature_path) DO UPDATE SET
          role=excluded.role, ambiguous=excluded.ambiguous,
          evidence=m9_feature_roles.evidence+1`)
        .run(taskId, item.path, assigned, ambiguous ? 1 : 0);
    }

    const descriptors = changes
      .filter(item => roleCounts.get(item.role) === 1)
      .map(item => {
        const row = this.db.prepare(`SELECT role, ambiguous FROM m9_feature_roles
          WHERE task_id = ? AND feature_path = ?`).get(taskId, item.path);
        if (!row || row.ambiguous) return null;
        const effect = typeof item.before === 'number'
          ? 'delta:' + (item.after - item.before)
          : 'set:' + encode(item.after);
        return row.role + '=' + effect;
      }).filter(Boolean).sort();

    let operator = null;
    let signature = '';
    if (descriptors.length) {
      signature = descriptors.join('|');
      operator = 'm9:' + createHash('sha256').update(signature).digest('hex').slice(0, 20);
      const profile = this.db.prepare('SELECT * FROM m9_operator_profiles WHERE operator = ?').get(operator);
      const sources = new Set(profile ? JSON.parse(profile.source_tasks_json) : []);
      sources.add(taskId);
      this.db.prepare(`INSERT INTO m9_operator_profiles(operator, signature, evidence, source_tasks_json)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(operator) DO UPDATE SET evidence=evidence+1,
          source_tasks_json=excluded.source_tasks_json`)
        .run(operator, signature, encode([...sources].sort()));
    }

    const priorAction = this.db.prepare(`SELECT operator, signature, ambiguous
      FROM m9_action_profiles WHERE task_id = ? AND local_action = ?`)
      .get(taskId, String(action));
    const actionConflict = priorAction && priorAction.signature !== signature;
    const actionAmbiguous = Boolean(priorAction?.ambiguous || actionConflict || !operator);
    const finalOperator = actionAmbiguous ? null : operator;
    this.db.prepare(`INSERT INTO m9_action_profiles
      (task_id, local_action, operator, signature, ambiguous, evidence)
      VALUES (?, ?, ?, ?, ?, 1)
      ON CONFLICT(task_id, local_action) DO UPDATE SET
        operator=excluded.operator, signature=excluded.signature,
        ambiguous=excluded.ambiguous, evidence=m9_action_profiles.evidence+1`)
      .run(taskId, String(action), finalOperator, signature, actionAmbiguous ? 1 : 0);

    return {
      operator: finalOperator,
      signature,
      discoveredRoles: changes.filter(item => roleCounts.get(item.role) === 1).length,
      ambiguousFeatures: changes.filter(item => roleCounts.get(item.role) > 1).length,
      beforeConcepts: this.concepts(taskId, beforeObservation),
      afterConcepts: this.concepts(taskId, afterObservation)
    };
  }

  wrap(adapter) {
    this.validateBase(adapter);
    const discovery = this;
    const taskId = adapter.taskId;
    return {
      taskId,
      baseAdapter: adapter,
      observe: environment => adapter.observe(environment),
      actions: (observation, concepts) => adapter.actions(observation, concepts),
      actionPolicy: (action, observation, concepts) => adapter.actionPolicy(action, observation, concepts),
      isGoal: (observation, concepts) => adapter.isGoal(observation, concepts),
      concepts: observation => discovery.concepts(taskId, observation),
      operators: observation => Object.fromEntries(
        adapter.actions(observation).map(action => [action, discovery.operatorFor(taskId, action)])),
      learnRepresentation: (before, action, after) =>
        discovery.learnTransition(taskId, action, before, after)
    };
  }

  summary(taskId = null) {
    const features = taskId
      ? this.db.prepare('SELECT * FROM m9_feature_roles WHERE task_id = ? ORDER BY feature_path').all(taskId)
      : this.db.prepare('SELECT * FROM m9_feature_roles ORDER BY task_id, feature_path').all();
    const actions = taskId
      ? this.db.prepare('SELECT * FROM m9_action_profiles WHERE task_id = ? ORDER BY local_action').all(taskId)
      : this.db.prepare('SELECT * FROM m9_action_profiles ORDER BY task_id, local_action').all();
    const operators = this.db.prepare('SELECT * FROM m9_operator_profiles ORDER BY operator').all()
      .map(row => ({ ...row, sourceTasks: JSON.parse(row.source_tasks_json) }));
    return {
      featureRoles: features,
      actionProfiles: actions,
      operatorProfiles: operators,
      discoveredFeatureCount: features.length,
      ambiguousFeatureCount: features.filter(row => row.ambiguous).length,
      discoveredActionCount: actions.length,
      ambiguousActionCount: actions.filter(row => row.ambiguous).length
    };
  }
}
