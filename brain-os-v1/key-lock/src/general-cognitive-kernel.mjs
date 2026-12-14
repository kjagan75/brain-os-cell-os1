import { DatabaseSync } from 'node:sqlite';

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
}
function encode(value) { return JSON.stringify(stable(value)); }
function key(value) { return encode(value); }

/**
 * Shared, task-neutral cognitive kernel.
 * Adapters explicitly map domain observations to canonical features and action
 * labels. The model deliberately excludes task IDs from transition keys so
 * verified action consequences can transfer across compatible tasks.
 */
export class GeneralCognitiveKernel {
  constructor(databasePath, { minimumConfidence = 0.75, maximumPlanDepth = 32 } = {}) {
    if (!(minimumConfidence > 0.5 && minimumConfidence <= 1)) {
      throw new RangeError('minimumConfidence must be in (0.5, 1]');
    }
    this.minimumConfidence = minimumConfidence;
    this.maximumPlanDepth = maximumPlanDepth;
    this.db = new DatabaseSync(databasePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m4_transition_outcomes (
        state_key TEXT NOT NULL, action TEXT NOT NULL, next_state_json TEXT NOT NULL,
        observations INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY(state_key, action, next_state_json)
      );
      CREATE TABLE IF NOT EXISTS m4_experiences (
        id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL, seed INTEGER NOT NULL,
        step INTEGER NOT NULL, state_json TEXT NOT NULL, action TEXT NOT NULL,
        next_state_json TEXT NOT NULL, predicted_state_json TEXT, prediction_error INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_m4_experiences_task ON m4_experiences(task_id, seed);
      CREATE TABLE IF NOT EXISTS m4_goal_runs (
        goal_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, seed INTEGER NOT NULL,
        status TEXT NOT NULL, steps INTEGER NOT NULL, progress_json TEXT NOT NULL,
        stop_reason TEXT
      );
    `);
    this.readOutcomes = this.db.prepare(`
      SELECT next_state_json, observations FROM m4_transition_outcomes
      WHERE state_key = ? AND action = ? ORDER BY observations DESC
    `);
    this.upsertOutcome = this.db.prepare(`
      INSERT INTO m4_transition_outcomes(state_key, action, next_state_json, observations)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(state_key, action, next_state_json)
      DO UPDATE SET observations = observations + 1
    `);
    this.insertExperience = this.db.prepare(`
      INSERT INTO m4_experiences(task_id, seed, step, state_json, action,
        next_state_json, predicted_state_json, prediction_error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }

  validateAdapter(adapter) {
    for (const method of ['observe', 'features', 'actions', 'isGoal']) {
      if (typeof adapter?.[method] !== 'function') throw new TypeError('adapter.' + method + ' must be a function');
    }
    if (typeof adapter.taskId !== 'string' || !adapter.taskId) throw new TypeError('adapter.taskId is required');
  }

  predict(features, action) {
    const rows = this.readOutcomes.all(key(features), action);
    const total = rows.reduce((sum, row) => sum + row.observations, 0);
    if (!total) return { supported: false, support: 0, confidence: 0, outcomes: 0 };
    const best = rows[0];
    const confidence = best.observations / total;
    return {
      supported: confidence >= this.minimumConfidence,
      nextFeatures: JSON.parse(best.next_state_json),
      support: total, confidence, outcomes: rows.length
    };
  }

  learn(taskId, seed, step, features, action, nextFeatures, prediction = null) {
    this.upsertOutcome.run(key(features), action, key(nextFeatures));
    const error = prediction?.supported ? Number(key(prediction.nextFeatures) !== key(nextFeatures)) : null;
    this.insertExperience.run(taskId, seed, step, key(features), action, key(nextFeatures),
      prediction?.supported ? key(prediction.nextFeatures) : null, error);
    return { predictionError: error };
  }

  plan(initialFeatures, isGoal, actions, maxDepth = this.maximumPlanDepth) {
    const queue = [{ features: initialFeatures, path: [] }];
    const visited = new Set([key(initialFeatures)]);
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (isGoal(current.features)) return current.path;
      if (current.path.length >= maxDepth) continue;
      for (const action of actions) {
        const prediction = this.predict(current.features, action);
        if (!prediction.supported) continue;
        const nextKey = key(prediction.nextFeatures);
        if (visited.has(nextKey)) continue;
        visited.add(nextKey);
        queue.push({ features: prediction.nextFeatures, path: [...current.path, action] });
      }
    }
    return null;
  }

  cycle(environment, adapter) {
    this.validateAdapter(adapter);
    const observation = adapter.observe(environment);
    const features = stable(adapter.features(observation));
    if (adapter.isGoal(observation, features)) {
      return { acted: false, stopReason: 'goal-reached', features };
    }
    const actions = [...new Set(adapter.actions(observation))];
    if (!actions.length) return { acted: false, stopReason: 'no-actions', features };
    const plan = this.plan(features, candidate => adapter.isGoalFeatures
      ? adapter.isGoalFeatures(candidate) : false, actions);
    const action = plan?.[0] ?? actions.find(candidate => !this.predict(features, candidate).supported);
    if (!action) return { acted: false, stopReason: 'no-confident-plan-or-probe', features };
    const prediction = this.predict(features, action);
    environment.step(action);
    const nextObservation = adapter.observe(environment);
    const nextFeatures = stable(adapter.features(nextObservation));
    const learned = this.learn(adapter.taskId, observation.seed, observation.step ?? 0,
      features, action, nextFeatures, prediction);
    return {
      acted: true, action, planned: Boolean(plan), prediction,
      observedFeatures: nextFeatures, predictionError: learned.predictionError,
      goalReached: adapter.isGoal(nextObservation, nextFeatures)
    };
  }

  executeGoal(environment, adapter, { goalId, maxSteps = 100 } = {}) {
    this.validateAdapter(adapter);
    if (!goalId) throw new TypeError('goalId is required');
    const initial = adapter.observe(environment);
    const seed = initial.seed;
    const existing = this.db.prepare('SELECT * FROM m4_goal_runs WHERE goal_id = ?').get(goalId);
    if (existing && (existing.task_id !== adapter.taskId || existing.seed !== seed)) {
      throw new Error('goalId is already bound to another task or seed');
    }
    if (existing && existing.progress_json !== key(adapter.features(initial))) {
      throw new Error('restored environment state does not match persisted goal progress');
    }
    let steps = existing?.steps ?? 0;
    let current = initial;
    let stopReason = null;
    for (let count = 0; count < maxSteps && !adapter.isGoal(current, adapter.features(current)); count++) {
      const result = this.cycle(environment, adapter);
      if (!result.acted) { stopReason = result.stopReason; break; }
      current = adapter.observe(environment);
      steps++;
    }
    const complete = adapter.isGoal(current, adapter.features(current));
    const status = complete ? 'completed' : 'paused';
    stopReason ??= complete ? null : 'step-budget-exhausted';
    this.db.prepare(`
      INSERT INTO m4_goal_runs(goal_id, task_id, seed, status, steps, progress_json, stop_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(goal_id) DO UPDATE SET status=excluded.status, steps=excluded.steps,
        progress_json=excluded.progress_json, stop_reason=excluded.stop_reason
    `).run(goalId, adapter.taskId, seed, status, steps, key(adapter.features(current)), stopReason);
    return { goalId, taskId: adapter.taskId, seed, status, steps,
      progress: stable(adapter.features(current)), stopReason };
  }

  get experienceCount() {
    return this.db.prepare('SELECT COUNT(*) AS count FROM m4_experiences').get().count;
  }
  get transitionCount() {
    return this.db.prepare('SELECT COUNT(DISTINCT state_key || action) AS count FROM m4_transition_outcomes').get().count;
  }
  close() { this.db.close(); }
}
