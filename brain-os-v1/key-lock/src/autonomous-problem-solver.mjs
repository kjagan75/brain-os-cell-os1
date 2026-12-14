const META = new Set(['seed', 'step', 'taskId', 'taskType', 'episodeId', 'timestamp']);
const stable = value => Array.isArray(value) ? value.map(stable)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])]))
    : value;
const json = value => JSON.stringify(stable(value));

export function discoverObservationFeatures(observation) {
  const features = {};
  const visit = (value, path) => {
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      if (path && !META.has(path.split('.').at(-1))) features[path] = value;
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, path ? path + '.' + index : String(index)));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [name, child] of Object.entries(value)) {
        if (META.has(name)) continue;
        visit(child, path ? path + '.' + name : name);
      }
    }
  };
  visit(observation, '');
  return stable(features);
}

function contextFor(features, excludedPath) {
  const context = {};
  for (const [path, value] of Object.entries(features)) {
    if (path === excludedPath || typeof value === 'number') continue;
    context[path] = value;
  }
  return context;
}
function effectBetween(before, after) {
  if (Object.is(before, after)) return { type: 'unchanged', value: null };
  if (typeof before === 'number' && typeof after === 'number') {
    return { type: 'delta', value: after - before };
  }
  return { type: 'set', value: after };
}
function applyEffect(before, effect) {
  if (effect.type === 'unchanged') return before;
  if (effect.type === 'delta') return before + effect.value;
  if (effect.type === 'toggle') return !before;
  return effect.value;
}
function entropy(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total || counts.length < 2) return 0;
  return -counts.reduce((sum, count) => count ? sum + (count / total) * Math.log2(count / total) : sum, 0);
}

/**
 * M5 hypothesis-driven solver.
 * It discovers observable scalar features, learns competing effects per action
 * and categorical context, actively probes uncertain actions, and composes
 * supported effects into plans. The adapter supplies only environment I/O,
 * legal actions and the task's goal predicate.
 */
export class AutonomousProblemSolver {
  constructor(kernel, { minimumConfidence = 0.75, maximumPlanDepth = 40 } = {}) {
    if (!kernel?.db) throw new TypeError('An open GeneralCognitiveKernel is required');
    if (!(minimumConfidence > 0.5 && minimumConfidence <= 1)) throw new RangeError('minimumConfidence must be in (0.5, 1]');
    this.kernel = kernel;
    this.db = kernel.db;
    this.minimumConfidence = minimumConfidence;
    this.maximumPlanDepth = maximumPlanDepth;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m5_effect_hypotheses (
        action TEXT NOT NULL, feature_path TEXT NOT NULL, context_json TEXT NOT NULL,
        effect_type TEXT NOT NULL, effect_json TEXT NOT NULL, evidence INTEGER NOT NULL,
        PRIMARY KEY(action, feature_path, context_json, effect_type, effect_json)
      );
      CREATE TABLE IF NOT EXISTS m5_experiments (
        id INTEGER PRIMARY KEY AUTOINCREMENT, goal_id TEXT NOT NULL, task_id TEXT NOT NULL,
        action TEXT NOT NULL, before_json TEXT NOT NULL, after_json TEXT NOT NULL,
        predicted_json TEXT, prediction_error INTEGER, information_gain REAL NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_m5_hypotheses_lookup
        ON m5_effect_hypotheses(action, feature_path, context_json);
      CREATE TABLE IF NOT EXISTS m5_runs (
        goal_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, status TEXT NOT NULL,
        actions INTEGER NOT NULL, probes INTEGER NOT NULL, features_json TEXT NOT NULL,
        stop_reason TEXT
      );
    `);
    this.readHypotheses = this.db.prepare(`
      SELECT effect_type, effect_json, evidence FROM m5_effect_hypotheses
      WHERE action = ? AND feature_path = ? AND context_json = ?
      ORDER BY evidence DESC
    `);
    this.upsertHypothesis = this.db.prepare(`
      INSERT INTO m5_effect_hypotheses(action, feature_path, context_json, effect_type, effect_json, evidence)
      VALUES (?, ?, ?, ?, ?, 1)
      ON CONFLICT(action, feature_path, context_json, effect_type, effect_json)
      DO UPDATE SET evidence = evidence + 1
    `);
    this.insertExperiment = this.db.prepare(`
      INSERT INTO m5_experiments(goal_id, task_id, action, before_json, after_json,
        predicted_json, prediction_error, information_gain)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }

  validate(adapter) {
    for (const method of ['observe', 'actions', 'isGoal']) {
      if (typeof adapter?.[method] !== 'function') throw new TypeError('adapter.' + method + ' must be a function');
    }
    if (typeof adapter.taskId !== 'string' || !adapter.taskId) throw new TypeError('adapter.taskId is required');
  }

  hypotheses(action, featurePath, context) {
    return this.readHypotheses.all(action, featurePath, json(context));
  }

  predict(features, action) {
    const next = { ...features };
    const evidence = [];
    for (const [path, before] of Object.entries(features)) {
      const rows = this.hypotheses(action, path, contextFor(features, path));
      const total = rows.reduce((sum, row) => sum + row.evidence, 0);
      if (!total) continue;
      const best = rows[0];
      const confidence = best.evidence / total;
      if (confidence < this.minimumConfidence) continue;
      const effect = { type: best.effect_type, value: JSON.parse(best.effect_json) };
      next[path] = applyEffect(before, effect);
      evidence.push({ feature: path, effect: effect.type, support: total, confidence });
    }
    if (!evidence.length || evidence.length !== Object.keys(features).length) {
      return { supported: false, features: null, confidence: 0, evidence };
    }
    return {
      supported: true, features: stable(next),
      confidence: Math.min(...evidence.map(item => item.confidence)), evidence
    };
  }

  learn(action, before, after) {
    const paths = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const path of paths) {
      if (!(path in before) || !(path in after)) continue;
      const context = json(contextFor(before, path));
      let effect = effectBetween(before[path], after[path]);
      if (typeof before[path] === 'boolean' && typeof after[path] === 'boolean' && before[path] !== after[path]) {
        const prior = this.readHypotheses.all(action, path, context);
        const oppositeSet = prior.find(row => row.effect_type === 'set' && row.effect_json === json(before[path]));
        if (oppositeSet) {
          this.db.prepare('DELETE FROM m5_effect_hypotheses WHERE action = ? AND feature_path = ? AND context_json = ?')
            .run(action, path, context);
          this.db.prepare('INSERT INTO m5_effect_hypotheses(action, feature_path, context_json, effect_type, effect_json, evidence) VALUES (?, ?, ?, ?, ?, ?)')
            .run(action, path, context, 'toggle', json(null), oppositeSet.evidence + 1);
          continue;
        }
      }
      this.upsertHypothesis.run(action, path, context, effect.type, json(effect.value));
    }
  }

  informationGain(action, features) {
    let score = 0;
    for (const path of Object.keys(features)) {
      const rows = this.hypotheses(action, path, contextFor(features, path));
      const counts = rows.map(row => row.evidence);
      const total = counts.reduce((a, b) => a + b, 0);
      score += total ? entropy(counts) + 1 / (total + 1) : 1;
    }
    return score;
  }

  plan(initial, adapter, actions) {
    const queue = [{ features: initial, path: [] }];
    const visited = new Set([json(initial)]);
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (adapter.isGoal(null, current.features)) return current.path;
      if (current.path.length >= this.maximumPlanDepth) continue;
      for (const action of actions) {
        const prediction = this.predict(current.features, action);
        if (!prediction.supported) continue;
        const nextKey = json(prediction.features);
        if (visited.has(nextKey)) continue;
        visited.add(nextKey);
        queue.push({ features: prediction.features, path: [...current.path, action] });
      }
    }
    return null;
  }

  chooseExperiment(actions, features, seed = 0) {
    const scored = actions.map(action => ({
      action, informationGain: this.informationGain(action, features)
    }));
    scored.sort((a, b) => b.informationGain - a.informationGain || String(a.action).localeCompare(String(b.action)));
    if (!scored.length) return null;
    const offset = Math.abs(Number(seed) || 0) % scored.length;
    const best = scored[0];
    return { ...best, tieBreakIndex: offset };
  }

  run(environment, adapter, { goalId, maxActions = 100 } = {}) {
    this.validate(adapter);
    if (!goalId) throw new TypeError('goalId is required');
    const initialObservation = adapter.observe(environment);
    const seed = initialObservation.seed ?? 0;
    const initial = discoverObservationFeatures(initialObservation);
    const saved = this.db.prepare('SELECT * FROM m5_runs WHERE goal_id = ?').get(goalId);
    if (saved && saved.task_id !== adapter.taskId) throw new Error('goalId is bound to another task');
    if (saved && saved.features_json !== json(initial)) throw new Error('restored observation does not match persisted M5 progress');
    if (saved?.status === 'completed') return this.status(goalId);
    let actionsTaken = saved?.actions ?? 0;
    let probes = saved?.probes ?? 0;
    let observation = initialObservation;
    let features = initial;
    let stopReason = null;
    const startingActions = actionsTaken;

    while (!adapter.isGoal(observation, features) && actionsTaken - startingActions < maxActions) {
      const available = [...new Set(adapter.actions(observation))];
      if (!available.length) { stopReason = 'no-available-actions'; break; }
      const plan = this.plan(features, adapter, available);
      let action;
      let informationGain = 0;
      if (plan?.length) {
        action = plan[0];
      } else {
        const experiment = this.chooseExperiment(available, features, seed + actionsTaken);
        action = experiment?.action;
        informationGain = experiment?.informationGain ?? 0;
        probes++;
      }
      if (action === undefined || action === null) { stopReason = 'no-action-selected'; break; }
      const prediction = this.predict(features, action);
      environment.step(action);
      const nextObservation = adapter.observe(environment);
      const nextFeatures = discoverObservationFeatures(nextObservation);
      const predictionError = prediction.supported
        ? Number(prediction.evidence.some(item => json(prediction.features[item.feature]) !== json(nextFeatures[item.feature]))) : null;
      this.learn(action, features, nextFeatures);
      this.insertExperiment.run(goalId, adapter.taskId, String(action), json(features),
        json(nextFeatures), prediction.supported ? json(prediction.features) : null,
        predictionError, informationGain);
      actionsTaken++;
      observation = nextObservation;
      features = nextFeatures;
      this.db.prepare(`
        INSERT INTO m5_runs(goal_id, task_id, status, actions, probes, features_json, stop_reason)
        VALUES (?, ?, 'running', ?, ?, ?, NULL)
        ON CONFLICT(goal_id) DO UPDATE SET status='running', actions=excluded.actions,
          probes=excluded.probes, features_json=excluded.features_json, stop_reason=NULL
      `).run(goalId, adapter.taskId, actionsTaken, probes, json(features));
    }

    const complete = adapter.isGoal(observation, features);
    const status = complete ? 'completed' : 'paused';
    stopReason ??= complete ? null : 'action-budget-exhausted';
    this.db.prepare(`
      INSERT INTO m5_runs(goal_id, task_id, status, actions, probes, features_json, stop_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(goal_id) DO UPDATE SET status=excluded.status, actions=excluded.actions,
        probes=excluded.probes, features_json=excluded.features_json, stop_reason=excluded.stop_reason
    `).run(goalId, adapter.taskId, status, actionsTaken, probes, json(features), stopReason);
    return this.status(goalId);
  }

  status(goalId) {
    const row = this.db.prepare('SELECT * FROM m5_runs WHERE goal_id = ?').get(goalId);
    if (!row) return null;
    const experiments = this.db.prepare(`
      SELECT action, prediction_error, information_gain FROM m5_experiments
      WHERE goal_id = ? ORDER BY id
    `).all(goalId);
    return {
      goalId, taskId: row.task_id, status: row.status, actions: row.actions,
      probes: row.probes, features: JSON.parse(row.features_json), stopReason: row.stop_reason,
      experiments
    };
  }

  hypothesisSummary() {
    return this.db.prepare(`
      SELECT action, feature_path AS feature, context_json AS context,
        effect_type AS effect, effect_json AS value, evidence
      FROM m5_effect_hypotheses ORDER BY action, feature_path, evidence DESC
    `).all().map(row => ({ ...row, context: JSON.parse(row.context), value: JSON.parse(row.value) }));
  }
}
