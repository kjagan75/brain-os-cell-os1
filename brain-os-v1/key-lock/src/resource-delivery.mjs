import { ACTIONS } from './key-lock.mjs';
import { ResourceDeliveryTaskAdapter } from './task-adapter.mjs';

const SIZE = 7;
const DELTA = Object.freeze({
  up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0]
});

/**
 * A second task domain: collect one parcel, then deliver it to a depot.
 * It deliberately exposes the same small spatial-task observation/action
 * contract consumed by the existing cognitive loop, while using different
 * world semantics (parcel ownership and delivery rather than keys and doors).
 */
export class ResourceDeliveryEnvironment {
  constructor({ seed, start = { x: 6, y: 6 }, parcel = { x: 0, y: 6 }, depot = { x: 0, y: 0 } }) {
    if (!Number.isInteger(seed)) throw new TypeError('resource-delivery seed must be an integer');
    for (const [label, point] of Object.entries({ start, parcel, depot })) {
      if (!point || !Number.isInteger(point.x) || !Number.isInteger(point.y) ||
          point.x < 0 || point.y < 0 || point.x >= SIZE || point.y >= SIZE) {
        throw new TypeError(label + ' must be a coordinate inside the 7x7 world');
      }
    }
    if ((start.x === parcel.x && start.y === parcel.y) ||
        (start.x === depot.x && start.y === depot.y) ||
        (parcel.x === depot.x && parcel.y === depot.y)) {
      throw new TypeError('start, parcel and depot must occupy different cells');
    }
    this.seed = seed;
    this.position = { ...start };
    this.parcel = { ...parcel };
    this.depot = { ...depot };
    this.hasParcel = false;
    this.done = false;
    this.steps = 0;
    this.grid = Array.from({ length: SIZE }, () => Array(SIZE).fill('.'));
    this.grid[parcel.y][parcel.x] = 'P';
    this.grid[depot.y][depot.x] = 'G';
  }

  observe() {
    return Object.freeze({
      seed: this.seed,
      position: { ...this.position },
      goal: { ...this.depot },
      hasParcel: this.hasParcel,
      grid: this.grid.map(row => row.join('')),
      legalActions: [...ACTIONS],
      step: this.steps,
      done: this.done,
      taskType: 'resource-delivery'
    });
  }

  step(action) {
    if (!ACTIONS.includes(action)) throw new Error('unknown action: ' + action);
    if (this.done) throw new Error('delivery is already complete');
    const [dx, dy] = DELTA[action];
    const x = this.position.x + dx;
    const y = this.position.y + dy;
    const moved = x >= 0 && y >= 0 && x < SIZE && y < SIZE;
    const start = { ...this.position };
    if (moved) this.position = { x, y };
    const target = moved ? this.grid[y][x] : '#';
    if (target === 'P') this.hasParcel = true;
    if (target === 'G' && this.hasParcel) this.done = true;
    this.steps++;
    const observation = this.observe();
    return Object.freeze({
      observation, moved, target, done: this.done,
      deltaX: this.position.x - start.x,
      deltaY: this.position.y - start.y,
      delivered: this.done
    });
  }
}

export function exploreResourceDelivery(agent, seed, budget = 180) {
  const environment = new ResourceDeliveryEnvironment({ seed });
  const adapter = new ResourceDeliveryTaskAdapter();
  const learningEnvironment = adapter.toLearningEnvironment(environment);
  let randomState = (seed >>> 0) || 1;
  const random = () => {
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    return (randomState >>> 0) / 4294967296;
  };
  while (!environment.done && environment.steps < budget) {
    const action = ACTIONS[Math.floor(random() * ACTIONS.length)];
    agent.actAndLearn(learningEnvironment, action);
  }
  return { success: environment.done, steps: environment.steps };
}
