import { TaskAdapter } from './task-adapter.mjs';

/** Adapter for numeric, non-spatial resource-management tasks. */
export class ResourceManagementTaskAdapter extends TaskAdapter {
  constructor() {
    super();
    this.engineKind = 'discrete';
  }
  isComplete(observation) { return observation.delivered >= observation.targetDeliveries; }
  progressState(observation) {
    return {
      energy: observation.energy, wood: observation.wood,
      supplies: observation.supplies, delivered: observation.delivered,
      complete: this.isComplete(observation)
    };
  }
  getSeed(observation) { return observation.seed; }
}
