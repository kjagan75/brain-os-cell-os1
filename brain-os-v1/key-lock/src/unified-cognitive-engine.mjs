import { KeyLockTaskAdapter } from './task-adapter.mjs';

/**
 * Unified public engine. M4 adapters can use the transferable general kernel;
 * legacy spatial/discrete routes remain available during migration.
 */
export class UnifiedCognitiveEngine {
  constructor({ spatialAgent, discreteAgent, generalKernel = null, autonomousSolver = null, transferKnowledge = null, reliableAutonomy = null }) {
    if (!spatialAgent || !discreteAgent) {
      throw new TypeError('UnifiedCognitiveEngine requires spatialAgent and discreteAgent');
    }
    this.spatialAgent = spatialAgent;
    this.discreteAgent = discreteAgent;
    this.generalKernel = generalKernel;
    this.autonomousSolver = autonomousSolver;
    this.transferKnowledge = transferKnowledge;
    this.reliableAutonomy = reliableAutonomy;
  }

  cycle(environment, { adapter = new KeyLockTaskAdapter() } = {}) {
    const observation = adapter.observe(environment);
    if (adapter.engineKind === 'general') {
      if (!this.generalKernel) throw new Error('generalKernel is required for general task adapters');
      return { ...this.generalKernel.cycle(environment, adapter),
        taskType: adapter.taskId, observation: adapter.observe(environment) };
    }
    if (adapter.isComplete?.(observation) ?? Boolean(observation.done)) {
      return { acted: false, stopReason: 'goal-reached', taskType: observation.taskType ?? 'spatial', observation };
    }
    const result = adapter.engineKind === 'discrete'
      ? this.discreteAgent.cycle(environment)
      : this.spatialAgent.cycle(environment, { adapter });
    return {
      ...result,
      taskType: observation.taskType ?? (adapter.engineKind === 'discrete' ? 'resource-management' : 'spatial'),
      observation: result.observation ?? result.observed ?? observation,
      outcome: result.observed ?? result.observation ?? null
    };
  }

  runAutonomousGoal(environment, adapter, options) {
    if (!this.autonomousSolver) throw new Error('autonomousSolver is required for autonomous goal execution');
    return this.autonomousSolver.run(environment, adapter, options);
  }

  runTransferGoal(environment, adapter, options) {
    if (!this.transferKnowledge) throw new Error('transferKnowledge is required for cross-task transfer');
    return this.transferKnowledge.run(environment, adapter, options);
  }

  runReliableGoal(environment, adapter, options) {
    if (!this.reliableAutonomy) throw new Error('reliableAutonomy is required for guarded goal execution');
    return this.reliableAutonomy.run(environment, adapter, options);
  }

  executeGeneralGoal(environment, adapter, options) {
    if (!this.generalKernel) throw new Error('generalKernel is required for general goal execution');
    return this.generalKernel.executeGoal(environment, adapter, options);
  }

  close() {
    this.spatialAgent.close();
    this.discreteAgent.close();
    this.generalKernel?.close();
  }
}

/** Generic goal runner shared by both legacy adapter families. */
export class UnifiedGoalExecutor {
  constructor(engine, database) {
    this.engine = engine;
    this.db = database;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS unified_goal_runs (
        goal_id TEXT PRIMARY KEY, task_type TEXT NOT NULL, seed INTEGER NOT NULL,
        status TEXT NOT NULL, steps INTEGER NOT NULL DEFAULT 0,
        progress_json TEXT NOT NULL, stop_reason TEXT,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS unified_goal_steps (
        id INTEGER PRIMARY KEY AUTOINCREMENT, goal_id TEXT NOT NULL,
        step INTEGER NOT NULL, action TEXT, progress_json TEXT NOT NULL,
        UNIQUE(goal_id, step)
      );
    `);
    this.getRun = this.db.prepare('SELECT * FROM unified_goal_runs WHERE goal_id = ?');
    this.insertRun = this.db.prepare(`
      INSERT INTO unified_goal_runs(goal_id, task_type, seed, status, progress_json)
      VALUES (?, ?, ?, 'running', ?)
      ON CONFLICT(goal_id) DO NOTHING`);
    this.updateRun = this.db.prepare(`
      UPDATE unified_goal_runs SET status = ?, steps = ?, progress_json = ?,
        stop_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE goal_id = ?`);
    this.insertStep = this.db.prepare(`
      INSERT OR REPLACE INTO unified_goal_steps(goal_id, step, action, progress_json)
      VALUES (?, ?, ?, ?)`);
  }

  execute(environment, { adapter, goalId, maxSteps = 100 } = {}) {
    if (!adapter || typeof adapter.progressState !== 'function' ||
        typeof adapter.isComplete !== 'function' || typeof adapter.getSeed !== 'function') {
      throw new TypeError('adapter must implement progressState, isComplete and getSeed');
    }
    const observation = adapter.observe(environment);
    const seed = adapter.getSeed(observation);
    const taskType = observation.taskType ?? adapter.engineKind ?? 'task';
    const id = goalId ?? taskType + ':' + seed;
    const initialProgress = adapter.progressState(observation);
    this.db.prepare(`
      INSERT INTO unified_goal_runs(goal_id, task_type, seed, status, progress_json)
      VALUES (?, ?, ?, 'running', ?)
      ON CONFLICT(goal_id) DO NOTHING
    `).run(id, taskType, seed, JSON.stringify(initialProgress));
    const saved = this.getRun.get(id);
    if (saved.seed !== seed || saved.task_type !== taskType) {
      throw new Error('goalId is already associated with a different task or seed');
    }
    if (saved.status === 'completed') return this.status(id);
    let steps = saved.steps;
    let current = observation;
    let stopReason = null;
    while (!adapter.isComplete(current) && steps - saved.steps < maxSteps) {
      const result = this.engine.cycle(environment, { adapter });
      if (!result.acted) { stopReason = result.stopReason ?? 'engine-stopped'; break; }
      current = adapter.observe(environment);
      steps++;
      const progress = adapter.progressState(current);
      this.insertStep.run(id, steps, result.action ?? null, JSON.stringify(progress));
      this.updateRun.run(adapter.isComplete(current) ? 'completed' : 'running',
        steps, JSON.stringify(progress), null, id);
    }
    if (adapter.isComplete(current)) {
      this.updateRun.run('completed', steps, JSON.stringify(adapter.progressState(current)), null, id);
    } else {
      stopReason ??= 'step-budget-exhausted';
      this.updateRun.run('paused', steps, JSON.stringify(adapter.progressState(current)), stopReason, id);
    }
    return this.status(id);
  }

  status(goalId) {
    const row = this.getRun.get(goalId);
    if (!row) return null;
    return {
      goalId: row.goal_id, taskType: row.task_type, seed: row.seed,
      status: row.status, steps: row.steps,
      progress: JSON.parse(row.progress_json), stopReason: row.stop_reason,
      history: this.db.prepare('SELECT step, action, progress_json FROM unified_goal_steps WHERE goal_id = ? ORDER BY step')
        .all(goalId).map(item => ({ step: item.step, action: item.action, progress: JSON.parse(item.progress_json) }))
    };
  }
}
