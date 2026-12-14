const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));

/**
 * M8 integrated general-purpose task runtime.
 * Structured task requests flow through the existing unified engine, M7
 * guarded executor and M6 shared knowledge store. No LLM is used for control.
 */
export class GeneralIntelligenceRuntime {
  constructor({ kernel, knowledge, reliableAutonomy, engine, representationDiscovery = null, semanticIntelligence = null, closedLoopLearning = null, experimentalLearning = null }) {
    if (!kernel?.db || knowledge?.db !== kernel.db || reliableAutonomy?.db !== kernel.db) {
      throw new TypeError('M8 requires kernel, M6 knowledge and M7 executor sharing one SQLite database');
    }
    if (!engine || engine.reliableAutonomy !== reliableAutonomy ||
        typeof engine.runReliableGoal !== 'function') {
      throw new TypeError('M8 requires UnifiedCognitiveEngine wired to the supplied M7 executor');
    }
    this.db = kernel.db;
    this.knowledge = knowledge;
    this.reliableAutonomy = reliableAutonomy;
    if (representationDiscovery && representationDiscovery.db !== kernel.db) {
      throw new TypeError('M9 discovery must share the existing SQLite database');
    }
    if (semanticIntelligence && semanticIntelligence.db !== kernel.db) {
      throw new TypeError('M10 semantic intelligence must share the existing SQLite database');
    }
    this.engine = engine;
    this.representationDiscovery = representationDiscovery;
    this.semanticIntelligence = semanticIntelligence;
    if (closedLoopLearning && closedLoopLearning.db !== kernel.db) {
      throw new TypeError('M11 closed-loop learning must share the existing SQLite database');
    }
    this.closedLoopLearning = closedLoopLearning;
    if (experimentalLearning && experimentalLearning.db !== kernel.db) {
      throw new TypeError('M12 experimental learning must share the existing SQLite database');
    }
    if (experimentalLearning && experimentalLearning.m11 !== closedLoopLearning) {
      throw new TypeError('M12 must use the runtime M11 closed-loop learning instance');
    }
    this.experimentalLearning = experimentalLearning;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m8_task_submissions (
        request_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, goal TEXT NOT NULL,
        criteria_json TEXT NOT NULL, max_actions INTEGER NOT NULL,
        status TEXT NOT NULL, report_json TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_m8_task_status ON m8_task_submissions(status, created_at);
    `);
  }

  validate(request, adapter) {
    if (!request || typeof request !== 'object') throw new TypeError('task request is required');
    for (const field of ['requestId', 'taskId', 'goal']) {
      if (typeof request[field] !== 'string' || !request[field].trim()) {
        throw new TypeError('request.' + field + ' must be a non-empty string');
      }
    }
    if (!Array.isArray(request.successCriteria) || !request.successCriteria.length ||
        request.successCriteria.some(item => typeof item !== 'string' || !item.trim())) {
      throw new TypeError('successCriteria must be a non-empty array of descriptions');
    }
    const maxActions = request.maxActions ?? 100;
    if (!Number.isInteger(maxActions) || maxActions < 1 || maxActions > 10000) {
      throw new RangeError('maxActions must be an integer from 1 to 10000');
    }
    if (request.executionMode !== undefined && request.executionMode !== 'guarded') {
      throw new Error('M8 currently supports guarded execution only');
    }
    if (adapter?.taskId !== request.taskId) throw new Error('task request and adapter taskId must match');
    for (const method of ['observe', 'actions', 'concepts', 'operators', 'actionPolicy', 'isGoal']) {
      if (typeof adapter?.[method] !== 'function') throw new TypeError('adapter.' + method + ' must be a function');
    }
    return { ...request, maxActions, executionMode: 'guarded' };
  }

  submit(request, environment, adapter) {
    const executionAdapter = this.representationDiscovery
      ? this.representationDiscovery.wrap(adapter) : adapter;
    const task = this.validate(request, executionAdapter);
    const criteria = encode(task.successCriteria);
    const saved = this.db.prepare('SELECT * FROM m8_task_submissions WHERE request_id = ?')
      .get(task.requestId);
    if (saved && (saved.task_id !== task.taskId || saved.goal !== task.goal ||
        saved.criteria_json !== criteria)) {
      throw new Error('requestId is already bound to a different task specification');
    }
    if (saved?.status === 'completed' && saved.report_json) return JSON.parse(saved.report_json);

    this.db.prepare(`INSERT INTO m8_task_submissions
      (request_id, task_id, goal, criteria_json, max_actions, status)
      VALUES (?, ?, ?, ?, ?, 'running')
      ON CONFLICT(request_id) DO UPDATE SET status='running',
        max_actions=excluded.max_actions, updated_at=CURRENT_TIMESTAMP`)
      .run(task.requestId, task.taskId, task.goal, criteria, task.maxActions);

    let execution;
    try {
      execution = this.engine.runReliableGoal(environment, executionAdapter, {
        runId: task.requestId, maxActions: task.maxActions
      });
    } catch (error) {
      this.db.prepare(`UPDATE m8_task_submissions SET status='failed',
        report_json=?, updated_at=CURRENT_TIMESTAMP WHERE request_id=?`)
        .run(encode({ requestId: task.requestId, status: 'failed',
          error: String(error.message ?? error) }), task.requestId);
      throw error;
    }

    const observation = executionAdapter.observe(environment);
    const decisions = execution.decisions ?? [];
    const operators = [
      ...Object.values(executionAdapter.operators(observation) ?? {}),
      ...decisions.map(item => item.operator)
    ];
    const operatorSet = new Set(operators.filter(value => typeof value === 'string'));
    const provenance = this.knowledge.summary().filter(item => operatorSet.has(item.operator));
    const sourceTasks = [...new Set(provenance.flatMap(item => item.sourceTasks))].sort();
    const transferredEffects = provenance.filter(item => item.sourceTasks.some(id => id !== task.taskId));
    const executed = decisions.filter(item => item.action && item.decision !== 'abstain');
    const report = {
      requestId: task.requestId,
      taskId: task.taskId,
      goal: task.goal,
      successCriteria: task.successCriteria,
      executionMode: task.executionMode,
      status: execution.status,
      goalVerified: Boolean(executionAdapter.isGoal(observation, executionAdapter.concepts(observation))),
      actionCount: execution.actions,
      predictionMismatches: execution.mismatches,
      abstentions: execution.abstentions,
      policyRejections: execution.safetyRejections,
      stopReason: execution.stopReason,
      finalConcepts: execution.concepts,
      knowledgeEvidence: {
        operatorsConsidered: [...operatorSet].sort(),
        learnedEffectCount: provenance.length,
        transferredEffectCount: transferredEffects.length,
        sourceTaskCount: sourceTasks.length,
        sourceTasks
      },
      decisionTrace: decisions,
      representationDiscovery: this.representationDiscovery?.summary(task.taskId) ?? null,
      semanticIntelligence: this.semanticIntelligence?.summary(task.taskId) ?? null,
      closedLoopLearning: this.closedLoopLearning?.summary(task.taskId) ?? null,
      explanation: this.explain(task, execution, sourceTasks, transferredEffects.length)
    };
    this.db.prepare(`UPDATE m8_task_submissions SET status=?, report_json=?,
      updated_at=CURRENT_TIMESTAMP WHERE request_id=?`)
      .run(report.status, encode(report), task.requestId);
    return report;
  }

  runExperiments(specification) {
    if (!this.experimentalLearning) throw new Error('M12 autonomous experimental learning is not configured');
    return this.experimentalLearning.run(specification);
  }

  recordPairedEvaluation(evaluation) {
    if (!this.closedLoopLearning) throw new Error('M11 closed-loop learning is not configured');
    return this.closedLoopLearning.recordPairedTrial(evaluation);
  }

  explain(task, execution, sourceTasks, transferredEffects) {
    const statements = [];
    if (execution.status === 'completed') {
      statements.push('The adapter verified the requested goal predicate.');
    } else {
      statements.push('The goal was not verified; execution stopped without claiming success.');
    }
    if (transferredEffects) {
      statements.push(transferredEffects + ' learned action-effect records were available from prior task experience.');
    } else {
      statements.push('No prior-task effect transfer was evidenced for the exposed operators.');
    }
    if (execution.mismatches) {
      statements.push(execution.mismatches + ' prediction mismatch(es) were observed and fed back into shared knowledge.');
    }
    if (execution.abstentions) {
      statements.push('The executor abstained ' + execution.abstentions + ' time(s) when it could not justify another permitted action.');
    }
    if (execution.safetyRejections) {
      statements.push(execution.safetyRejections + ' candidate action(s) were rejected by adapter policy or precondition checks.');
    }
    if (sourceTasks.length) statements.push('Knowledge provenance is retained for ' + sourceTasks.length + ' source task(s).');
    statements.push('The task goal and success criteria were supplied as structured input; this report does not claim autonomous natural-language interpretation.');
    return statements;
  }

  status(requestId) {
    const row = this.db.prepare('SELECT * FROM m8_task_submissions WHERE request_id = ?')
      .get(requestId);
    if (!row) return null;
    return { requestId: row.request_id, taskId: row.task_id, goal: row.goal,
      status: row.status, report: row.report_json ? JSON.parse(row.report_json) : null };
  }

  recent(limit = 20) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('limit must be from 1 to 100');
    return this.db.prepare(`SELECT request_id AS requestId, task_id AS taskId,
      goal, status, created_at AS createdAt, updated_at AS updatedAt
      FROM m8_task_submissions ORDER BY created_at DESC LIMIT ?`).all(limit);
  }
}
