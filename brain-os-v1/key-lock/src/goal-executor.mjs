import { GoalSpecification } from './goal-spec.mjs';
import { KeyLockTaskAdapter } from './task-adapter.mjs';

/**
 * Executes a declarative goal through the shared cognitive loop.
 * Environments provide observations; the goal specification defines success
 * and ordered subgoal completion without embedding task-specific branch logic.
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
      CREATE TABLE IF NOT EXISTS goal_definitions (
        goal_id TEXT PRIMARY KEY REFERENCES goal_runs(goal_id),
        spec_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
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
    this.getDefinition = this.db.prepare('SELECT spec_json FROM goal_definitions WHERE goal_id = ?');
    this.insertRun = this.db.prepare(`
      INSERT INTO goal_runs(goal_id, seed, status, active_subgoal, steps)
      VALUES (?, ?, 'running', 'pending', 0)
      ON CONFLICT(goal_id) DO NOTHING
    `);
    this.insertDefinition = this.db.prepare(`
      INSERT INTO goal_definitions(goal_id, spec_json) VALUES (?, ?)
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
    const definition = this.getDefinition.get(goalId);
    return {
      goalId: run.goal_id, seed: run.seed, status: run.status,
      activeSubgoal: run.active_subgoal, steps: run.steps,
      goalSpecification: definition ? JSON.parse(definition.spec_json) : null,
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

  execute(environment, {
    goalId = `key-lock:${environment.seed}`,
    maxSteps = 80,
    goalSpec = undefined,
    taskAdapter = new KeyLockTaskAdapter()
  } = {}) {
    const specification = goalSpec instanceof GoalSpecification
      ? goalSpec : new GoalSpecification(goalSpec);
    this.insertRun.run(goalId, environment.seed);
    const existing = this.getRun.get(goalId);
    if (existing.seed !== environment.seed) {
      throw new Error('goalId is already associated with a different environment seed');
    }
    this.insertDefinition.run(goalId, specification.serialized);
    const savedDefinition = this.getDefinition.get(goalId);
    if (savedDefinition.spec_json !== specification.serialized) {
      throw new Error('goalId is already associated with a different goal specification');
    }
    if (existing.status === 'completed') return this.status(goalId);

    let steps = existing.steps;
    let stopReason = null;
    let observation = taskAdapter.observe(environment);
    while (!specification.isComplete(observation) && steps - existing.steps < maxSteps) {
      const subgoal = specification.activeSubgoal(observation);
      const result = this.cognitive.cycle(environment, { adapter: taskAdapter });
      if (!result.acted) {
        stopReason = result.stopReason ?? 'planner-stopped';
        this.insertProgress.run(
          goalId, steps, subgoal, null, JSON.stringify(taskAdapter.progressState(observation).position),
          taskAdapter.progressState(observation).carrying ? 1 : 0, taskAdapter.progressState(observation).complete ? 1 : 0, JSON.stringify({ stopReason })
        );
        break;
      }
      steps++;
      observation = taskAdapter.observe(environment);
      const nextSubgoal = specification.activeSubgoal(observation);
      this.insertProgress.run(
        goalId, steps, subgoal, result.action, JSON.stringify(taskAdapter.progressState(observation).position),
        taskAdapter.progressState(observation).carrying ? 1 : 0, taskAdapter.progressState(observation).complete ? 1 : 0,
        JSON.stringify({
          prediction: result.prediction,
          predictionError: result.predictionError,
          feedback: result.provenance.feedback
        })
      );
      this.updateRun.run(
        specification.isComplete(observation) ? 'completed' : 'running',
        nextSubgoal, steps, JSON.stringify(taskAdapter.progressState(observation).position), null, goalId
      );
    }

    if (specification.isComplete(observation)) {
      this.updateRun.run('completed', 'completed', steps,
        JSON.stringify(taskAdapter.progressState(observation).position), null, goalId);
    } else {
      stopReason ??= 'step-budget-exhausted';
      this.updateRun.run('paused', specification.activeSubgoal(observation),
        steps, JSON.stringify(taskAdapter.progressState(observation).position), stopReason, goalId);
    }
    return this.status(goalId);
  }
}
