const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));
const same = (a, b) => encode(a) === encode(b);

/**
 * M7 reliability and guarded execution layer over M6 cross-task knowledge.
 * The adapter is the authority for legal actions, preconditions and safety
 * policy. This layer enforces that contract, audits predictions/outcomes,
 * avoids repeated no-progress actions and persists restartable checkpoints.
 */
export class ReliableAutonomy {
  constructor(kernel, knowledge, {
    minimumConfidence = 0.75, maximumRisk = 0.25, maxNoProgress = 2,
    maxPredictionError = 0.5
  } = {}) {
    if (!kernel?.db || knowledge?.db !== kernel.db) {
      throw new TypeError('M7 requires M6 knowledge and the same open cognitive kernel');
    }
    if (!(minimumConfidence > 0.5 && minimumConfidence <= 1)) throw new RangeError('minimumConfidence must be in (0.5, 1]');
    if (!(maximumRisk >= 0 && maximumRisk <= 1)) throw new RangeError('maximumRisk must be in [0, 1]');
    if (!Number.isInteger(maxNoProgress) || maxNoProgress < 1) throw new RangeError('maxNoProgress must be a positive integer');
    this.db = kernel.db;
    this.knowledge = knowledge;
    this.policy = { minimumConfidence, maximumRisk, maxNoProgress, maxPredictionError };
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m7_execution_runs (
        run_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, seed_json TEXT NOT NULL,
        status TEXT NOT NULL, actions INTEGER NOT NULL, mismatches INTEGER NOT NULL,
        abstentions INTEGER NOT NULL, safety_rejections INTEGER NOT NULL,
        concepts_json TEXT NOT NULL, stop_reason TEXT
      );
      CREATE TABLE IF NOT EXISTS m7_decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, step INTEGER NOT NULL,
        state_json TEXT NOT NULL, action TEXT, operator TEXT, prediction_json TEXT,
        observed_json TEXT, confidence REAL, risk REAL, decision TEXT NOT NULL,
        reason TEXT, prediction_error REAL, UNIQUE(run_id, step)
      );
      CREATE TABLE IF NOT EXISTS m7_no_progress (
        task_id TEXT NOT NULL, state_json TEXT NOT NULL, action TEXT NOT NULL,
        attempts INTEGER NOT NULL, PRIMARY KEY(task_id, state_json, action)
      );
      CREATE INDEX IF NOT EXISTS idx_m7_decisions_run ON m7_decisions(run_id, step);
    `);
  }

  validate(adapter) {
    for (const method of ['observe', 'actions', 'concepts', 'operators', 'actionPolicy', 'isGoal']) {
      if (typeof adapter?.[method] !== 'function') throw new TypeError('adapter.' + method + ' must be a function');
    }
    if (typeof adapter.taskId !== 'string' || !adapter.taskId) throw new TypeError('adapter.taskId is required');
  }

  policyFor(adapter, action, observation, concepts) {
    const policy = adapter.actionPolicy(action, observation, concepts) ?? {};
    const risk = policy.risk ?? 1;
    const cost = policy.cost ?? 1;
    if (typeof risk !== 'number' || risk < 0 || risk > 1 ||
        typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0) {
      throw new TypeError('actionPolicy must return risk in [0,1] and positive finite cost');
    }
    return { ...policy, risk, cost, safe: policy.safe === true };
  }

  failureCount(taskId, concepts, action) {
    return this.db.prepare(`SELECT attempts FROM m7_no_progress
      WHERE task_id = ? AND state_json = ? AND action = ?`)
      .get(taskId, encode(concepts), action)?.attempts ?? 0;
  }

  recordDecision(runId, step, data) {
    this.db.prepare(`INSERT OR REPLACE INTO m7_decisions
      (run_id, step, state_json, action, operator, prediction_json, observed_json,
       confidence, risk, decision, reason, prediction_error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(runId, step, encode(data.state), data.action ?? null, data.operator ?? null,
        data.prediction ? encode(data.prediction) : null,
        data.observed ? encode(data.observed) : null,
        data.confidence ?? null, data.risk ?? null, data.decision,
        data.reason ?? null, data.predictionError ?? null);
  }

  run(environment, adapter, { runId, maxActions = 100 } = {}) {
    this.validate(adapter);
    if (!runId) throw new TypeError('runId is required');
    if (!Number.isInteger(maxActions) || maxActions < 1) throw new RangeError('maxActions must be a positive integer');
    let observation = adapter.observe(environment);
    let concepts = stable(adapter.concepts(observation));
    const seed = encode(adapter.getSeed ? adapter.getSeed(observation) : observation.seed ?? null);
    const saved = this.db.prepare('SELECT * FROM m7_execution_runs WHERE run_id = ?').get(runId);
    if (saved && (saved.task_id !== adapter.taskId || saved.seed_json !== seed)) {
      throw new Error('runId is bound to another task or seed');
    }
    if (saved && saved.concepts_json !== encode(concepts)) {
      throw new Error('restored environment state does not match persisted M7 checkpoint');
    }
    if (saved?.status === 'completed') return this.status(runId);
    let actions = saved?.actions ?? 0;
    let mismatches = saved?.mismatches ?? 0;
    let abstentions = saved?.abstentions ?? 0;
    let safetyRejections = saved?.safety_rejections ?? 0;
    const initialActions = actions;
    let stopReason = null;

    while (!adapter.isGoal(observation, concepts) && actions - initialActions < maxActions) {
      const operatorMap = adapter.operators(observation) ?? {};
      const candidates = [...new Set(adapter.actions(observation))].map(action => {
        const operator = operatorMap[action];
        const policy = this.policyFor(adapter, action, observation, concepts);
        const prediction = typeof operator === 'string'
          ? this.knowledge.predict(operator, concepts, { excludeTask: adapter.taskId }) : null;
        const confidence = prediction?.evidence.length
          ? Math.min(...prediction.evidence.map(item => item.confidence)) : 0;
        const blockedAttempts = this.failureCount(adapter.taskId, concepts, action);
        const preconditionsMet = policy.preconditionsMet !== false;
        const allowed = policy.safe && preconditionsMet && policy.risk <= this.policy.maximumRisk &&
          blockedAttempts < this.policy.maxNoProgress;
        return { action, operator, policy, prediction, confidence, blockedAttempts, allowed,
          supported: Boolean(prediction?.supported && confidence >= this.policy.minimumConfidence) };
      });

      safetyRejections += candidates.filter(item => !item.allowed).length;
      const allowed = candidates.filter(item => item.allowed);
      const supported = allowed.filter(item => item.supported);
      const plan = this.knowledge.plan(concepts,
        supported.map(item => ({ action: item.action, operator: item.operator })),
        state => adapter.isGoal(observation, state));
      let selected = plan?.length
        ? supported.find(item => item.action === plan[0].action)
        : null;

      if (!selected) {
        const exploratory = allowed.filter(item => item.policy.allowExplore === true)
          .sort((a, b) => a.policy.risk - b.policy.risk ||
            a.policy.cost - b.policy.cost || a.action.localeCompare(b.action));
        selected = exploratory[0] ?? null;
      }

      if (!selected) {
        abstentions++;
        stopReason = allowed.length ? 'no-supported-safe-action' : 'all-actions-rejected-by-policy';
        this.recordDecision(runId, actions + 1, { state: concepts, decision: 'abstain', reason: stopReason });
        break;
      }

      const predicted = selected.prediction?.concepts ?? null;
      let nextObservation;
      try {
        environment.step(selected.action);
        nextObservation = adapter.observe(environment);
      } catch (error) {
        this.recordDecision(runId, actions + 1, { state: concepts, action: selected.action,
          operator: selected.operator, prediction: predicted, confidence: selected.confidence,
          risk: selected.policy.risk, decision: 'execution-error', reason: String(error.message ?? error) });
        stopReason = 'execution-error';
        abstentions++;
        break;
      }
      const discovered = typeof adapter.learnRepresentation === 'function'
        ? adapter.learnRepresentation(observation, selected.action, nextObservation) : null;
      const nextConcepts = stable(discovered?.afterConcepts ?? adapter.concepts(nextObservation));
      const learningBefore = stable(discovered?.beforeConcepts ?? concepts);
      const effectiveOperator = discovered?.operator ?? selected.operator;
      const progress = !same(concepts, nextConcepts);
      const mismatch = Boolean(predicted && !same(predicted, nextConcepts));
      const predictionError = predicted
        ? Object.keys({ ...predicted, ...nextConcepts }).filter(key => !same(predicted[key], nextConcepts[key])).length /
          Math.max(1, Object.keys({ ...predicted, ...nextConcepts }).length)
        : null;

      if (!progress) {
        this.db.prepare(`INSERT INTO m7_no_progress(task_id, state_json, action, attempts)
          VALUES (?, ?, ?, 1)
          ON CONFLICT(task_id, state_json, action) DO UPDATE SET attempts = attempts + 1`)
          .run(adapter.taskId, encode(concepts), selected.action);
      } else {
        this.db.prepare('DELETE FROM m7_no_progress WHERE task_id = ? AND state_json = ? AND action = ?')
          .run(adapter.taskId, encode(concepts), selected.action);
      }
      if (effectiveOperator) {
        this.knowledge.learn(adapter.taskId, effectiveOperator, learningBefore, nextConcepts, selected.action);
      }
      actions++;
      if (mismatch) mismatches++;
      this.recordDecision(runId, actions, { state: concepts, action: selected.action,
        operator: effectiveOperator, prediction: predicted, observed: nextConcepts,
        confidence: selected.confidence, risk: selected.policy.risk,
        decision: mismatch ? 'prediction-mismatch-replan' : 'executed',
        reason: !progress ? 'no-progress' : mismatch ? 'observed-outcome-differed' : null,
        predictionError });
      observation = nextObservation;
      concepts = nextConcepts;
      this.db.prepare(`INSERT INTO m7_execution_runs
        (run_id, task_id, seed_json, status, actions, mismatches, abstentions,
         safety_rejections, concepts_json, stop_reason)
        VALUES (?, ?, ?, 'running', ?, ?, ?, ?, ?, NULL)
        ON CONFLICT(run_id) DO UPDATE SET status='running', actions=excluded.actions,
          mismatches=excluded.mismatches, abstentions=excluded.abstentions,
          safety_rejections=excluded.safety_rejections, concepts_json=excluded.concepts_json,
          stop_reason=NULL`)
        .run(runId, adapter.taskId, seed, actions, mismatches, abstentions,
          safetyRejections, encode(concepts));
    }

    const complete = adapter.isGoal(observation, concepts);
    stopReason ??= complete ? null : 'action-budget-exhausted';
    this.db.prepare(`INSERT INTO m7_execution_runs
      (run_id, task_id, seed_json, status, actions, mismatches, abstentions,
       safety_rejections, concepts_json, stop_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(run_id) DO UPDATE SET status=excluded.status, actions=excluded.actions,
        mismatches=excluded.mismatches, abstentions=excluded.abstentions,
        safety_rejections=excluded.safety_rejections, concepts_json=excluded.concepts_json,
        stop_reason=excluded.stop_reason`)
      .run(runId, adapter.taskId, seed, complete ? 'completed' : 'paused',
        actions, mismatches, abstentions, safetyRejections, encode(concepts), stopReason);
    return this.status(runId);
  }

  status(runId) {
    const row = this.db.prepare('SELECT * FROM m7_execution_runs WHERE run_id = ?').get(runId);
    if (!row) return null;
    const decisions = this.db.prepare('SELECT * FROM m7_decisions WHERE run_id = ? ORDER BY step').all(runId);
    return { runId, taskId: row.task_id, status: row.status, actions: row.actions,
      mismatches: row.mismatches, abstentions: row.abstentions,
      safetyRejections: row.safety_rejections, concepts: JSON.parse(row.concepts_json),
      stopReason: row.stop_reason,
      decisions: decisions.map(item => ({ step: item.step, action: item.action,
        decision: item.decision, reason: item.reason, operator: item.operator, confidence: item.confidence,
        risk: item.risk, predictionError: item.prediction_error,
        prediction: item.prediction_json ? JSON.parse(item.prediction_json) : null,
        observed: item.observed_json ? JSON.parse(item.observed_json) : null }))
    };
  }
}
