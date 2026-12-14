/**
 * Shared contract between the cognitive engine and task environments.
 * Domain vocabulary stays inside environments; adapters expose stable
 * planner/learning representations.
 */
export class TaskAdapter {
  observe(environment) { return environment.observe(); }
  toPlannerObservation(observation) {
    throw new Error('TaskAdapter.toPlannerObservation must be implemented');
  }
  toLearningEnvironment(environment) {
    throw new Error('TaskAdapter.toLearningEnvironment must be implemented');
  }
  progressState(observation) {
    return { position: observation.position ?? null, carrying: Boolean(observation.carrying),
      complete: Boolean(observation.done) };
  }
  getSeed(observation) { return observation.seed; }
}

/** Adapter contract for the M4 task-neutral, transferable cognitive kernel. */
export class GeneralTaskAdapter extends TaskAdapter {
  constructor(taskId) {
    super();
    if (typeof taskId !== 'string' || !taskId) throw new TypeError('taskId is required');
    this.taskId = taskId;
    this.engineKind = 'general';
  }
  features() { throw new Error('GeneralTaskAdapter.features must be implemented'); }
  actions() { throw new Error('GeneralTaskAdapter.actions must be implemented'); }
  isGoal() { throw new Error('GeneralTaskAdapter.isGoal must be implemented'); }
}

function plannerProjection(observation, carrying) {
  return { ...observation, hasKey: Boolean(carrying),
    position: { ...observation.position }, goal: { ...observation.goal },
    grid: observation.grid.map(row => typeof row === 'string' ? row : row.join('')) };
}
class SpatialTaskAdapter extends TaskAdapter {
  carryingFromObservation() { throw new Error('SpatialTaskAdapter.carryingFromObservation must be implemented'); }
  toPlannerObservation(observation) {
    return plannerProjection(observation, this.carryingFromObservation(observation));
  }
  toLearningEnvironment(environment) {
    const adapter = this;
    return {
      observe() { return adapter.toPlannerObservation(adapter.observe(environment)); },
      step(action) {
        const result = environment.step(action);
        return { ...result, observation: adapter.toPlannerObservation(result.observation) };
      }
    };
  }
  progressState(observation) {
    return { position: observation.position ? { ...observation.position } : null,
      carrying: Boolean(this.carryingFromObservation(observation)), complete: Boolean(observation.done) };
  }
}
export class KeyLockTaskAdapter extends SpatialTaskAdapter {
  carryingFromObservation(observation) { return observation.hasKey; }
}
export class ResourceDeliveryTaskAdapter extends SpatialTaskAdapter {
  carryingFromObservation(observation) { return observation.hasParcel; }
}


/** Adapter contract for M5 hypothesis-driven autonomous problem solving. */
export class AutonomousTaskAdapter extends TaskAdapter {
  constructor(taskId) {
    super();
    if (typeof taskId !== 'string' || !taskId) throw new TypeError('taskId is required');
    this.taskId = taskId;
    this.engineKind = 'autonomous';
  }
  actions() { throw new Error('AutonomousTaskAdapter.actions must be implemented'); }
  isGoal() { throw new Error('AutonomousTaskAdapter.isGoal must be implemented'); }
}
