/**
 * Goal-directed execution over the shared M3 cognitive loop.
 * Key-Lock's explicit task decomposition is:
 *   1. acquire-key
 *   2. reach-goal (door access is represented in the learned transition model)
 * Completion is accepted only from the environment's terminal state.
 */
export class GoalDirectedExecutor {
  constructor(cognitiveLoop) {
    this.cognitive = cognitiveLoop;
    this.db = cognitiveLoop.store.db;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS goal_runs (
        goal_id TEXT PRIMARY KEY,
        seed INTEGER NOT NULL,
        status TEXT NOT NULL,
        active_subgoal TEXT NOT NULL,
        steps INTEGER NOT NULL DEFAULT 0,
        final_position_json TEXT,
        stop_reason TEXT,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS goal_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        goal_id TEXT NOT NULL REFERENCES goal_runs(goal_id),
        step INTEGER NOT NULL,
        subgoal TEXT NOT NULL,
        action TEXT,
        position_json TEXT NOT NULL,
        has_key INTEGER NOT NULL,
        environment_done INTEGER NOT NULL,
        outcome_json TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(goal_id, step)
      );
      CREATE INDEX IF NOT EXISTS idx_goal_progress_goal
        ON goal_progress(goal_id, step);
    `);
    this.getRun = this.db.prepare('SELECT * FROM goal_runs WHERE goal_id = ?');
    this.insertRun = this.db.prepare(`
      INSERT INTO goal_runs(goal_id, seed, status, active_subgoal, steps)
      VALUES (?, ?, 'running', 'acquire-key', 0)
      ON CONFLICT(goal_id) DO NOTHING
    `);
    this.insertProgress = this.db.prepare(`
      INSERT OR REPLACE INTO goal_progress
      (goal_id, step, subgoal, action, position_json, has_key, environment_done, outcome_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.updateRun = this.db.prepare(`
      UPDATE goal_runs SET status = ?, active_subgoal = ?, steps = ?,
        final_position_json = ?, stop_reason = ?, updated_at = CURRENT_TIMESTAMP
      WHERE goal_id = ?
    `);
  }

  status(goalId) {
    const run = this.getRun.get(goalId);
    if (!run) return null;
    return {
      goalId: run.goal_id, seed: run.seed, status: run.status,
      activeSubgoal: run.active_subgoal, steps: run.steps,
      finalPosition: run.final_position_json ? JSON.parse(run.final_position_json) : null,
      stopReason: run.stop_reason,
      progress: this.db.prepare(
        'SELECT step, subgoal, action, position_json, has_key, environment_done FROM goal_progress WHERE goal_id = ? ORDER BY step'
      ).all(goalId).map(row => ({
        step: row.step, subgoal: row.subgoal, action: row.action,
        position: JSON.parse(row.position_json), hasKey: Boolean(row.has_key),
        done: Boolean(row.environment_done)
      }))
    };
  }

  execute(environment, { goalId = `key-lock:${environment.seed}`, maxSteps = 80 } = {}) {
    this.insertRun.run(goalId, environment.seed);
    const existing = this.getRun.get(goalId);
    if (existing.seed !== environment.seed) {
      throw new Error('goalId is already associated with a different environment seed');
    }
    if (existing.status === 'completed') return this.status(goalId);

    let steps = existing.steps;
    let stopReason = null;
    while (!environment.done && steps - existing.steps < maxSteps) {
      const before = environment.observe();
      const subgoal = before.hasKey ? 'reach-goal' : 'acquire-key';
      const result = this.cognitive.cycle(environment);
      if (!result.acted) {
        stopReason = result.stopReason ?? 'planner-stopped';
        this.insertProgress.run(
          goalId, steps, subgoal, null, JSON.stringify(before.position),
          before.hasKey ? 1 : 0, before.done ? 1 : 0, JSON.stringify({ stopReason })
        );
        break;
      }
      steps++;
      const after = environment.observe();
      const nextSubgoal = after.done ? 'completed' : after.hasKey ? 'reach-goal' : 'acquire-key';
      this.insertProgress.run(
        goalId, steps, subgoal, result.action, JSON.stringify(after.position),
        after.hasKey ? 1 : 0, after.done ? 1 : 0,
        JSON.stringify({
          prediction: result.prediction,
          predictionError: result.predictionError,
          feedback: result.provenance.feedback
        })
      );
      this.updateRun.run(
        after.done ? 'completed' : 'running', nextSubgoal, steps,
        JSON.stringify(after.position), null, goalId
      );
    }

    const final = environment.observe();
    if (final.done) {
      this.updateRun.run('completed', 'completed', steps,
        JSON.stringify(final.position), null, goalId);
    } else {
      stopReason ??= 'step-budget-exhausted';
      this.updateRun.run('paused', final.hasKey ? 'reach-goal' : 'acquire-key',
        steps, JSON.stringify(final.position), stopReason, goalId);
    }
    return this.status(goalId);
  }
}
