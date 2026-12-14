import { DatabaseSync } from 'node:sqlite';
const ACTIONS = Object.freeze(['gather', 'craft', 'rest', 'deliver']);
function stateKey(state) {
  return JSON.stringify({ energy: state.energy, wood: state.wood, supplies: state.supplies, delivered: state.delivered });
}
/** Generic discrete state/action model with SQLite memory and learned-graph planning. */
export class GenericCognitiveAgent {
  constructor(databasePath) {
    this.db = new DatabaseSync(databasePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS generic_transition_model (
        state_key TEXT NOT NULL, action TEXT NOT NULL, next_state_json TEXT NOT NULL,
        observations INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(state_key, action));
      CREATE TABLE IF NOT EXISTS generic_task_experiences (
        id INTEGER PRIMARY KEY AUTOINCREMENT, task_type TEXT NOT NULL, seed INTEGER NOT NULL,
        step INTEGER NOT NULL, state_json TEXT NOT NULL, action TEXT NOT NULL,
        next_state_json TEXT NOT NULL, goal_reached INTEGER NOT NULL);
    `);
    this.getTransition = this.db.prepare('SELECT next_state_json FROM generic_transition_model WHERE state_key = ? AND action = ?');
    this.upsertTransition = this.db.prepare(`
      INSERT INTO generic_transition_model(state_key, action, next_state_json) VALUES (?, ?, ?)
      ON CONFLICT(state_key, action) DO UPDATE SET next_state_json = excluded.next_state_json, observations = observations + 1`);
    this.insertExperience = this.db.prepare(`
      INSERT INTO generic_task_experiences(task_type, seed, step, state_json, action, next_state_json, goal_reached)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
  }
  predict(state, action) {
    const row = this.getTransition.get(stateKey(state), action);
    return row ? JSON.parse(row.next_state_json) : null;
  }
  plan(initialState, isGoal, maxDepth = 30) {
    const queue = [{ state: initialState, path: [] }], visited = new Set([stateKey(initialState)]);
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (isGoal(current.state)) return current.path;
      if (current.path.length >= maxDepth) continue;
      for (const action of ACTIONS) {
        const next = this.predict(current.state, action);
        if (!next) continue;
        const key = stateKey(next);
        if (visited.has(key)) continue;
        visited.add(key); queue.push({ state: next, path: [...current.path, action] });
      }
    }
    return null;
  }
  learnFromOutcome(taskType, seed, state, action, nextState) {
    this.upsertTransition.run(stateKey(state), action, JSON.stringify(nextState));
    this.insertExperience.run(taskType, seed, state.step,
      JSON.stringify(state), action, JSON.stringify(nextState), nextState.done ? 1 : 0);
  }

  cycle(environment, { maxDepth = 30 } = {}) {
    const state = environment.observe();
    if (state.done) return { acted: false, stopReason: 'goal-reached', state };
    const isGoal = candidate => candidate.delivered >= environment.targetDeliveries;
    const plan = this.plan(state, isGoal, maxDepth);
    const action = plan?.[0] ?? ACTIONS.find(candidate => !this.predict(state, candidate));
    if (!action) return { acted: false, stopReason: 'no-unknown-action', state };
    environment.step(action);
    const nextState = environment.observe();
    this.learnFromOutcome(environment.taskType, environment.seed, state, action, nextState);
    return { acted: true, action, planned: Boolean(plan), observed: nextState, goalReached: nextState.done };
  }
  get experienceCount() { return this.db.prepare('SELECT COUNT(*) AS count FROM generic_task_experiences').get().count; }
  get learnedTransitionCount() { return this.db.prepare('SELECT COUNT(*) AS count FROM generic_transition_model').get().count; }
  close() { this.db.close(); }
}
/** Non-spatial resource task: gather, craft, rest and deliver. */
export class ResourceManagementEnvironment {
  constructor({ seed, energy = 4, wood = 0, supplies = 0, delivered = 0, targetDeliveries = 2 } = {}) {
    if (!Number.isInteger(seed)) throw new TypeError('seed must be an integer');
    Object.assign(this, { seed, energy, wood, supplies, delivered, targetDeliveries, steps: 0, taskType: 'resource-management' });
    this.done = delivered >= targetDeliveries;
  }
  observe() {
    return Object.freeze({ seed: this.seed, step: this.steps, energy: this.energy, wood: this.wood,
      supplies: this.supplies, delivered: this.delivered, done: this.done, targetDeliveries: this.targetDeliveries });
  }
  step(action) {
    if (!ACTIONS.includes(action)) throw new Error('unknown action: ' + action);
    if (this.done) throw new Error('task is already complete');
    switch (action) {
      case 'gather': if (this.energy >= 1 && this.wood <= 2) { this.energy--; this.wood += 2; } break;
      case 'craft': if (this.energy >= 2 && this.wood >= 2 && this.supplies < 1) { this.energy -= 2; this.wood -= 2; this.supplies++; } break;
      case 'rest': this.energy = Math.min(4, this.energy + 2); break;
      case 'deliver': if (this.energy >= 1 && this.supplies >= 1) { this.energy--; this.supplies--; this.delivered++; } break;
    }
    this.steps++; this.done = this.delivered >= this.targetDeliveries;
    return this.observe();
  }
}
export function runResourceManagementEpisode(agent, environment, budget = 120) {
  const trace = [];
  while (!environment.done && environment.steps < budget) {
    const result = agent.cycle(environment);
    if (!result.acted) break;
    trace.push({ action: result.action, planned: result.planned, state: result.observed });
  }
  return { success: environment.done, steps: environment.steps, delivered: environment.delivered,
    trace, learnedTransitions: agent.learnedTransitionCount, experiences: agent.experienceCount };
}
