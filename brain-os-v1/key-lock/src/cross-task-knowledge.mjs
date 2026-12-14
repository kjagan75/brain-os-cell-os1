const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));
const contextFor = (state, role) => Object.fromEntries(
  Object.entries(state).filter(([key, value]) => key !== role && typeof value !== 'number')
);
const effectFor = (before, after) => Object.is(before, after)
  ? { type: 'unchanged', value: null }
  : typeof before === 'number' && typeof after === 'number'
    ? { type: 'delta', value: after - before }
    : { type: 'set', value: after };
const apply = (value, effect) => effect.type === 'delta' ? value + effect.value
  : effect.type === 'toggle' ? !value
    : effect.type === 'unchanged' ? value : effect.value;

/**
 * M6 persistent cross-task knowledge composition.
 *
 * Adapters expose canonical concept roles and operator identities. Task-local
 * action names and observation field names never enter the reusable model.
 * Evidence retains source-task provenance so transfer can be audited.
 */
export class CrossTaskKnowledge {
  constructor(kernel, { minimumConfidence = 0.75, maximumPlanDepth = 32 } = {}) {
    if (!kernel?.db) throw new TypeError('An open GeneralCognitiveKernel is required');
    if (!(minimumConfidence > 0.5 && minimumConfidence <= 1)) {
      throw new RangeError('minimumConfidence must be in (0.5, 1]');
    }
    this.db = kernel.db;
    this.minimumConfidence = minimumConfidence;
    this.maximumPlanDepth = maximumPlanDepth;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m6_operator_effects (
        operator TEXT NOT NULL, role TEXT NOT NULL, context_json TEXT NOT NULL,
        effect_type TEXT NOT NULL, effect_json TEXT NOT NULL, evidence INTEGER NOT NULL,
        source_tasks_json TEXT NOT NULL,
        PRIMARY KEY(operator, role, context_json, effect_type, effect_json)
      );
      CREATE TABLE IF NOT EXISTS m6_transfer_observations (
        id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL,
        local_action TEXT NOT NULL, operator TEXT NOT NULL,
        before_json TEXT NOT NULL, after_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS m6_goal_runs (
        goal_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, status TEXT NOT NULL,
        actions INTEGER NOT NULL, probes INTEGER NOT NULL, concepts_json TEXT NOT NULL,
        stop_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_m6_effect_lookup
        ON m6_operator_effects(operator, role, context_json);
    `);
    this.rows = this.db.prepare(`
      SELECT effect_type, effect_json, evidence, source_tasks_json
      FROM m6_operator_effects WHERE operator = ? AND role = ? AND context_json = ?
      ORDER BY evidence DESC
    `);
    this.upsert = this.db.prepare(`
      INSERT INTO m6_operator_effects(operator, role, context_json, effect_type,
        effect_json, evidence, source_tasks_json)
      VALUES (?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(operator, role, context_json, effect_type, effect_json)
      DO UPDATE SET evidence = evidence + 1,
        source_tasks_json = excluded.source_tasks_json
    `);
  }

  validate(adapter) {
    for (const method of ['observe', 'actions', 'concepts', 'operators', 'isGoal']) {
      if (typeof adapter?.[method] !== 'function') throw new TypeError('adapter.' + method + ' must be a function');
    }
    if (typeof adapter.taskId !== 'string' || !adapter.taskId) throw new TypeError('adapter.taskId is required');
  }

  learn(taskId, operator, before, after, localAction = operator) {
    if (!taskId || !operator) throw new TypeError('taskId and canonical operator are required');
    const tasks = new Set();
    for (const [role, beforeValue] of Object.entries(before)) {
      if (!(role in after)) continue;
      const context = encode(contextFor(before, role));
      let effect = effectFor(beforeValue, after[role]);
      const prior = this.rows.all(operator, role, context);
      if (typeof beforeValue === 'boolean' && typeof after[role] === 'boolean' &&
          beforeValue !== after[role]) {
        const opposite = prior.find(row => row.effect_type === 'set' &&
          row.effect_json === encode(beforeValue));
        if (opposite) {
          this.db.prepare(`DELETE FROM m6_operator_effects
            WHERE operator = ? AND role = ? AND context_json = ?`)
            .run(operator, role, context);
          const sources = new Set(JSON.parse(opposite.source_tasks_json));
          sources.add(taskId);
          this.db.prepare(`INSERT INTO m6_operator_effects(operator, role, context_json,
            effect_type, effect_json, evidence, source_tasks_json)
            VALUES (?, ?, ?, 'toggle', 'null', ?, ?)`)
            .run(operator, role, context, opposite.evidence + 1, encode([...sources].sort()));
          tasks.add(taskId);
          continue;
        }
      }
      const existing = prior.find(row => row.effect_type === effect.type &&
        row.effect_json === encode(effect.value));
      const sources = new Set(existing ? JSON.parse(existing.source_tasks_json) : []);
      sources.add(taskId);
      this.upsert.run(operator, role, context, effect.type, encode(effect.value), encode([...sources].sort()));
      tasks.add(taskId);
    }
    this.db.prepare(`INSERT INTO m6_transfer_observations(task_id, local_action, operator,
      before_json, after_json) VALUES (?, ?, ?, ?, ?)`)
      .run(taskId, String(localAction), operator, encode(before), encode(after));
    return { taskId, operator, rolesLearned: tasks.size };
  }

  predict(operator, concepts, { excludeTask = null } = {}) {
    const next = { ...concepts };
    const evidence = [];
    for (const [role, value] of Object.entries(concepts)) {
      const rows = this.rows.all(operator, role, encode(contextFor(concepts, role)));
      const total = rows.reduce((sum, row) => sum + row.evidence, 0);
      if (!total) continue;
      const best = rows[0];
      const confidence = best.evidence / total;
      if (confidence < this.minimumConfidence) continue;
      const sources = JSON.parse(best.source_tasks_json);
      next[role] = apply(value, { type: best.effect_type, value: JSON.parse(best.effect_json) });
      evidence.push({ role, effect: best.effect_type, support: total, confidence,
        sourceTasks: sources, transferred: sources.some(task => task !== excludeTask) });
    }
    return { supported: evidence.length > 0, concepts: stable(next), evidence,
      transferredEvidence: evidence.filter(item => item.transferred).length };
  }

  plan(initial, actions, isGoal) {
    const queue = [{ concepts: initial, path: [] }];
    const visited = new Set([encode(initial)]);
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (isGoal(current.concepts)) return current.path;
      if (current.path.length >= this.maximumPlanDepth) continue;
      for (const item of actions) {
        const prediction = this.predict(item.operator, current.concepts);
        if (!prediction.supported) continue;
        const key = encode(prediction.concepts);
        if (visited.has(key)) continue;
        visited.add(key);
        queue.push({ concepts: prediction.concepts, path: [...current.path, item] });
      }
    }
    return null;
  }

  run(environment, adapter, { goalId, maxActions = 100 } = {}) {
    this.validate(adapter);
    if (!goalId) throw new TypeError('goalId is required');
    const initialObservation = adapter.observe(environment);
    const initialConcepts = stable(adapter.concepts(initialObservation));
    const saved = this.db.prepare('SELECT * FROM m6_goal_runs WHERE goal_id = ?').get(goalId);
    if (saved && saved.task_id !== adapter.taskId) throw new Error('goalId is bound to another task');
    if (saved && saved.concepts_json !== encode(initialConcepts)) {
      throw new Error('restored observation does not match persisted M6 progress');
    }
    if (saved?.status === 'completed') return this.status(goalId);
    let observation = initialObservation;
    let concepts = initialConcepts;
    let actionsTaken = saved?.actions ?? 0;
    let probes = saved?.probes ?? 0;
    let transferredEvidence = 0;
    const startingActions = actionsTaken;
    let stopReason = null;
    while (!adapter.isGoal(observation, concepts) && actionsTaken - startingActions < maxActions) {
      const localActions = [...new Set(adapter.actions(observation))];
      const operatorMap = adapter.operators(observation);
      const choices = localActions.map(action => ({ action, operator: operatorMap[action] }))
        .filter(item => typeof item.operator === 'string' && item.operator.length);
      if (!choices.length) { stopReason = 'no-mapped-actions'; break; }
      const plan = this.plan(concepts, choices, state => adapter.isGoal(observation, state));
      let selected;
      if (plan?.length) {
        selected = plan[0];
      } else {
        const scored = choices.map(item => ({
          ...item,
          evidence: this.predict(item.operator, concepts, { excludeTask: adapter.taskId }).evidence
            .reduce((sum, row) => sum + row.support, 0)
        })).sort((a, b) => a.evidence - b.evidence || a.action.localeCompare(b.action));
        selected = scored[0];
        probes++;
      }
      const prediction = this.predict(selected.operator, concepts, { excludeTask: adapter.taskId });
      transferredEvidence += prediction.transferredEvidence;
      environment.step(selected.action);
      const nextObservation = adapter.observe(environment);
      const nextConcepts = stable(adapter.concepts(nextObservation));
      this.learn(adapter.taskId, selected.operator, concepts, nextConcepts, selected.action);
      actionsTaken++;
      observation = nextObservation;
      concepts = nextConcepts;
      this.db.prepare(`
        INSERT INTO m6_goal_runs(goal_id, task_id, status, actions, probes, concepts_json)
        VALUES (?, ?, 'running', ?, ?, ?)
        ON CONFLICT(goal_id) DO UPDATE SET status='running', actions=excluded.actions,
          probes=excluded.probes, concepts_json=excluded.concepts_json, stop_reason=NULL
      `).run(goalId, adapter.taskId, actionsTaken, probes, encode(concepts));
    }
    const complete = adapter.isGoal(observation, concepts);
    stopReason ??= complete ? null : 'action-budget-exhausted';
    this.db.prepare(`
      INSERT INTO m6_goal_runs(goal_id, task_id, status, actions, probes, concepts_json, stop_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(goal_id) DO UPDATE SET status=excluded.status, actions=excluded.actions,
        probes=excluded.probes, concepts_json=excluded.concepts_json, stop_reason=excluded.stop_reason
    `).run(goalId, adapter.taskId, complete ? 'completed' : 'paused',
      actionsTaken, probes, encode(concepts), stopReason);
    const result = this.status(goalId);
    result.transferredEvidence = transferredEvidence;
    return result;
  }

  status(goalId) {
    const row = this.db.prepare('SELECT * FROM m6_goal_runs WHERE goal_id = ?').get(goalId);
    if (!row) return null;
    return { goalId, taskId: row.task_id, status: row.status, actions: row.actions,
      probes: row.probes, concepts: JSON.parse(row.concepts_json), stopReason: row.stop_reason };
  }

  summary() {
    return this.db.prepare(`SELECT operator, role, effect_type AS effect,
      effect_json AS value, evidence, source_tasks_json AS sourceTasks
      FROM m6_operator_effects ORDER BY operator, role`).all()
      .map(row => ({ ...row, value: JSON.parse(row.value), sourceTasks: JSON.parse(row.sourceTasks) }));
  }
}
