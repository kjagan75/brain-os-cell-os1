/**
 * Shared contract between the cognitive engine and task environments.
 *
 * Environments keep their own domain vocabulary. Adapters provide a stable
 * spatial-task view for the current planner implementation and a learning
 * facade for recording action outcomes. The legacy binary carried-object
 * feature is confined to this boundary, never exposed by task environments.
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
    return {
      position: observation.position ?? null,
      carrying: Boolean(observation.carrying),
      complete: Boolean(observation.done)
    };
  }
  getSeed(observation) { return observation.seed; }
}

function plannerProjection(observation, carrying) {
  return {
    ...observation,
    hasKey: Boolean(carrying),
    position: { ...observation.position },
    goal: { ...observation.goal },
    grid: observation.grid.map(row => typeof row === 'string' ? row : row.join(''))
  };
}

class SpatialTaskAdapter extends TaskAdapter {
  carryingFromObservation() {
    throw new Error('SpatialTaskAdapter.carryingFromObservation must be implemented');
  }

  toPlannerObservation(observation) {
    return plannerProjection(observation, this.carryingFromObservation(observation));
  }

  toLearningEnvironment(environment) {
    const adapter = this;
    return {
      observe() {
        const observation = adapter.observe(environment);
        return adapter.toPlannerObservation(observation);
      },
      step(action) {
        const result = environment.step(action);
        return {
          ...result,
          observation: adapter.toPlannerObservation(result.observation)
        };
      }
    };
  }

  progressState(observation) {
    return {
      position: observation.position ? { ...observation.position } : null,
      carrying: Boolean(this.carryingFromObservation(observation)),
      complete: Boolean(observation.done)
    };
  }
}

export class KeyLockTaskAdapter extends SpatialTaskAdapter {
  carryingFromObservation(observation) { return observation.hasKey; }
}

export class ResourceDeliveryTaskAdapter extends SpatialTaskAdapter {
  carryingFromObservation(observation) { return observation.hasParcel; }
}
