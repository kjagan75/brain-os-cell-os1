import { DatabaseSync } from 'node:sqlite';

export const ACTIONS = Object.freeze(['up', 'right', 'down', 'left']);
const DELTA = Object.freeze({
  up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0]
});
const SIZE = 7;
// Require repeated evidence before a transition is trusted for planning.
const MIN_TRANSITION_SUPPORT = 2;

function rng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function createKeyLockLayout(seed, mechanism = 'standard') {
  const random = rng(seed);
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill('#'));
  // A guaranteed corridor forces the agent to acquire a variably placed key
  // before reaching a door whose location also varies between generated layouts.
  for (let x = 0; x < SIZE; x++) grid[SIZE - 1][x] = '.';
  for (let y = 0; y < SIZE; y++) grid[y][SIZE - 1] = '.';
  for (let x = 0; x < SIZE; x++) grid[3][x] = '.';
  for (let y = 1; y <= 3; y++) grid[y][0] = '.';
  // Seeded side passages create distinct maps without breaking solvability.
  for (let y = 1; y < SIZE - 1; y++) {
    for (let x = 1; x < SIZE - 1; x++) {
      if (random() < 0.22) grid[y][x] = '.';
    }
  }
  const keyX = mechanism === 'conveyor' ? SIZE - 1 : 1 + Math.floor(random() * (SIZE - 1));
  const doorY = 1 + Math.floor(random() * 3);
  grid[SIZE - 1][keyX] = 'K';
  grid[doorY][0] = 'D';
  grid[doorY - 1][0] = 'G';
  if (mechanism === 'conveyor') {
    // The start-to-key corridor crosses the conveyor; a lower bypass permits
    // return travel without assuming reversible conveyor dynamics.
    grid[SIZE - 1][3] = '>';
    for (const x of [2, 3, 4]) grid[SIZE - 2][x] = '.';
  }
  else if (mechanism !== 'standard') throw new Error('unknown mechanism: ' + mechanism);
  return grid.map(row => row.join(''));
}

export class KeyLockEnvironment {
  constructor({ seed, mechanism = 'standard', grid = createKeyLockLayout(seed, mechanism), visibilityRadius = null }) {
    if (!Array.isArray(grid) || grid.length !== SIZE || grid.some(row => row.length !== SIZE)) {
      throw new TypeError('Key-Lock grid must be a 7x7 array of strings');
    }
    this.seed = seed;
    this.visibilityRadius = visibilityRadius;
    this.mechanism = mechanism;
    this.grid = grid.map(row => [...row]);
    const findTile = tile => {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) if (this.grid[y][x] === tile) return { x, y };
      }
      throw new Error('Key-Lock layout is missing tile ' + tile);
    };
    this.goal = findTile('G');
    findTile('K');
    findTile('D');
    this.position = { x: 0, y: SIZE - 1 };
    this.hasKey = false;
    this.done = false;
    this.steps = 0;
  }

  observe() {
    return Object.freeze({
      seed: this.seed,
      position: { ...this.position },
      hasKey: this.hasKey,
      goal: { ...this.goal },
      grid: this.grid.map((row, y) => row.map((tile, x) => {
        if (this.visibilityRadius === null) return tile;
        return Math.abs(x - this.position.x) <= this.visibilityRadius &&
          Math.abs(y - this.position.y) <= this.visibilityRadius ? tile : '?';
      }).join('')),
      legalActions: [...ACTIONS],
      step: this.steps,
      done: this.done
    });
  }

  step(action) {
    if (!ACTIONS.includes(action)) throw new Error('unknown action: ' + action);
    if (this.done) throw new Error('episode is already complete');
    const [dx, dy] = DELTA[action];
    const x = this.position.x + dx;
    const y = this.position.y + dy;
    const target = x < 0 || y < 0 || x >= SIZE || y >= SIZE ? '#' : this.grid[y][x];
    let moved = false;
    const start = { ...this.position };
    const canEnter = tile => tile !== '#' && !(tile === 'D' && !this.hasKey);
    const enter = (nextX, nextY) => {
      const tile = this.grid[nextY][nextX];
      this.position = { x: nextX, y: nextY };
      moved = true;
      if (tile === 'K') this.hasKey = true;
      if (tile === 'G' && this.hasKey) this.done = true;
    };
    if (canEnter(target)) {
      enter(x, y);
      if (target === '>') {
        const pushedX = this.position.x + 1;
        const pushedY = this.position.y;
        if (pushedX < SIZE && canEnter(this.grid[pushedY][pushedX])) enter(pushedX, pushedY);
      }
    }
    this.steps++;
    return Object.freeze({
      observation: this.observe(), moved, target, done: this.done,
      deltaX: this.position.x - start.x, deltaY: this.position.y - start.y
    });
  }
}

function signature(targetTile, hasKey, action) {
  return [targetTile, hasKey ? 1 : 0, action].join('|');
}

export class TransitionModel {
  constructor(rows = []) {
    this.counts = new Map();
    for (const row of rows) {
      this.counts.set(row.signature, new Map(Object.entries(row.outcomes).map(([k, v]) => [k, Number(v)])));
    }
  }

  learn({ targetTile, hasKey, action, moved, deltaX, deltaY, nextHasKey }) {
    const key = signature(targetTile, hasKey, action);
    const [actionDx, actionDy] = DELTA[action];
    const dx = deltaX ?? (moved ? actionDx : 0);
    const dy = deltaY ?? (moved ? actionDy : 0);
    const outcome = dx + '|' + dy + '|' + (nextHasKey ? '1' : '0');
    if (!this.counts.has(key)) this.counts.set(key, new Map());
    const outcomes = this.counts.get(key);
    outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
  }

  predict({ targetTile, hasKey, action }) {
    const outcomes = this.counts.get(signature(targetTile, hasKey, action));
    if (!outcomes) return null;
    const entries = [...outcomes.entries()].sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    const [outcome, count] = entries[0];
    const confidence = count / total;
    if (total < MIN_TRANSITION_SUPPORT || confidence < 0.95) {
      return {
        supported: false, confidence, support: total,
        reason: total < MIN_TRANSITION_SUPPORT ? 'insufficient-support' : 'conflicting-outcomes'
      };
    }
    const parts = outcome.split('|');
    let dx, dy, nextHasKey;
    if (parts.length === 2) {
      const [actionDx, actionDy] = DELTA[action];
      const moved = parts[0] === '1';
      dx = moved ? actionDx : 0;
      dy = moved ? actionDy : 0;
      nextHasKey = parts[1] === '1';
    } else {
      dx = Number(parts[0]);
      dy = Number(parts[1]);
      nextHasKey = parts[2] === '1';
    }
    return { supported: true, moved: dx !== 0 || dy !== 0, deltaX: dx, deltaY: dy,
      nextHasKey, confidence, support: total };
  }

  toRows() {
    return [...this.counts.entries()].map(([key, outcomes]) => ({
      signature: key, outcomes: Object.fromEntries(outcomes)
    }));
  }

  get contextCount() { return this.counts.size; }
}

export class SqliteExperienceStore {
  constructor(databasePath) {
    this.db = new DatabaseSync(databasePath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS transition_counts (
        signature TEXT NOT NULL,
        outcome TEXT NOT NULL,
        count INTEGER NOT NULL,
        PRIMARY KEY(signature, outcome)
      );
      CREATE TABLE IF NOT EXISTS experiences (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        seed INTEGER NOT NULL,
        step INTEGER NOT NULL,
        observation_json TEXT NOT NULL,
        action TEXT NOT NULL,
        target_tile TEXT NOT NULL,
        moved INTEGER NOT NULL,
        next_observation_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS map_tiles (
        seed INTEGER NOT NULL,
        x INTEGER NOT NULL,
        y INTEGER NOT NULL,
        tile TEXT NOT NULL,
        PRIMARY KEY(seed, x, y)
      );
      CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        seed INTEGER NOT NULL,
        success INTEGER NOT NULL,
        steps INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    this.upsertCount = this.db.prepare(`
      INSERT INTO transition_counts(signature, outcome, count) VALUES(?, ?, 1)
      ON CONFLICT(signature, outcome) DO UPDATE SET count = count + 1
    `);
    this.insertExperience = this.db.prepare(`
      INSERT INTO experiences(seed, step, observation_json, action, target_tile, moved, next_observation_json)
      VALUES(?, ?, ?, ?, ?, ?, ?)
    `);
    this.insertRun = this.db.prepare('INSERT INTO runs(kind, seed, success, steps) VALUES(?, ?, ?, ?)');
    this.upsertMapTile = this.db.prepare(`
      INSERT INTO map_tiles(seed, x, y, tile) VALUES(?, ?, ?, ?)
      ON CONFLICT(seed, x, y) DO UPDATE SET tile = excluded.tile
    `);
    this.selectMapTiles = this.db.prepare('SELECT x, y, tile FROM map_tiles WHERE seed = ?');
  }

  loadModel() {
    const grouped = new Map();
    for (const row of this.db.prepare('SELECT signature, outcome, count FROM transition_counts').all()) {
      if (!grouped.has(row.signature)) grouped.set(row.signature, {});
      grouped.get(row.signature)[row.outcome] = row.count;
    }
    return new TransitionModel([...grouped].map(([signature, outcomes]) => ({ signature, outcomes })));
  }

  record({ observation, action, targetTile, moved, deltaX, deltaY, nextObservation }) {
    const key = signature(targetTile, observation.hasKey, action);
    const [actionDx, actionDy] = DELTA[action];
    const outcome = (deltaX ?? (moved ? actionDx : 0)) + '|' +
      (deltaY ?? (moved ? actionDy : 0)) + '|' + (nextObservation.hasKey ? '1' : '0');
    this.db.exec('BEGIN');
    try {
      this.upsertCount.run(key, outcome);
      this.insertExperience.run(
        observation.seed, observation.step, JSON.stringify(observation), action,
        targetTile, moved ? 1 : 0, JSON.stringify(nextObservation)
      );
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  rememberGrid(seed, grid) {
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        const tile = grid[y][x];
        if (tile !== '?') this.upsertMapTile.run(seed, x, y, tile);
      }
    }
  }

  rememberCell(seed, x, y, tile) {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE && tile !== '?') {
      this.upsertMapTile.run(seed, x, y, tile);
    }
  }

  loadMap(seed) {
    const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill('?'));
    for (const row of this.selectMapTiles.all(seed)) grid[row.y][row.x] = row.tile;
    return grid.map(row => row.join(''));
  }

  recordRun(kind, seed, success, steps) {
    this.insertRun.run(kind, seed, success ? 1 : 0, steps);
  }

  get experienceCount() {
    return this.db.prepare('SELECT COUNT(*) AS count FROM experiences').get().count;
  }

  close() { this.db.close(); }
}

function targetAt(observation, action) {
  const [dx, dy] = DELTA[action];
  const x = observation.position.x + dx;
  const y = observation.position.y + dy;
  if (x < 0 || y < 0 || y >= SIZE || x >= SIZE) return '#';
  return observation.grid[y][x];
}

export class KeyLockAgent {
  constructor(databasePath) {
    this.store = new SqliteExperienceStore(databasePath);
    this.model = this.store.loadModel();
  }

  observeAndLearn(observation, action, result) {
    this.store.rememberGrid(observation.seed, observation.grid);
    this.store.rememberGrid(result.observation.seed, result.observation.grid);
    const [dx, dy] = DELTA[action];
    this.store.rememberCell(observation.seed,
      observation.position.x + dx, observation.position.y + dy, result.target);
    // The attempted cell's tile is direct feedback from the action outcome.
    const targetTile = result.target;
    this.model.learn({
      targetTile, hasKey: observation.hasKey, action,
      moved: result.moved, deltaX: result.deltaX, deltaY: result.deltaY, nextHasKey: result.observation.hasKey
    });
    this.store.record({
      observation, action, targetTile, moved: result.moved,
      deltaX: result.deltaX, deltaY: result.deltaY,
      nextObservation: result.observation
    });
  }

  plan(observation) {
    this.store.rememberGrid(observation.seed, observation.grid);
    const knownGrid = this.store.loadMap(observation.seed);
    const planningObservation = { ...observation, grid: knownGrid };
    const start = { ...planningObservation.position, hasKey: planningObservation.hasKey, path: [] };
    const queue = [start];
    const visited = new Set([stateKey(start)]);
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (current.x === planningObservation.goal.x && current.y === planningObservation.goal.y && current.hasKey) {
        return current.path;
      }
      const currentObservation = { ...planningObservation, position: current, hasKey: current.hasKey };
      for (const action of ACTIONS) {
        const [dx, dy] = DELTA[action];
        const targetTile = targetAt(currentObservation, action);
        const prediction = this.model.predict({ targetTile, hasKey: current.hasKey, action });
        if (!prediction?.supported || !prediction.moved) continue;
        const next = {
          x: current.x + prediction.deltaX, y: current.y + prediction.deltaY,
          hasKey: prediction.nextHasKey,
          path: [...current.path, action]
        };
        if (next.x === planningObservation.goal.x && next.y === planningObservation.goal.y && next.hasKey) return next.path;
        if (next.x < 0 || next.y < 0 || next.x >= SIZE || next.y >= SIZE) continue;
        const key = stateKey(next);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push(next);
        }
      }
    }
    return null;
  }

  nextAction(observation) {
    this.lastActionWasFrontier = false;
    this.lastActionWasUnsupportedProbe = false;
    this.store.rememberGrid(observation.seed, observation.grid);
    const knownGrid = this.store.loadMap(observation.seed);
    const path = this.plan(observation);
    if (path?.length) return path[0];

    // Explore the nearest reachable frontier. Known transitions are traversed
    // only when the learned model supports movement; an unknown cell is probed
    // once and its actual tile is learned from the resulting sensor feedback.
    const start = { ...observation.position, hasKey: observation.hasKey, path: [] };
    const queue = [start];
    const visited = new Set([stateKey(start)]);
    let nearestUnsupportedProbe = null;
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      const currentObservation = { ...observation, position: current, hasKey: current.hasKey, grid: knownGrid };
      for (const action of ACTIONS) {
        const [dx, dy] = DELTA[action];
        const x = current.x + dx;
        const y = current.y + dy;
        if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
        const tile = knownGrid[y][x];
        if (tile === '?') {
          this.lastActionWasFrontier = true;
          return [...current.path, action][0];
        }
        if (tile === '#') continue;
        const prediction = this.model.predict({ targetTile: tile, hasKey: current.hasKey, action });
        if (!prediction?.supported) {
          const probePath = [...current.path, action];
          if (nearestUnsupportedProbe === null || probePath.length < nearestUnsupportedProbe.length) {
            nearestUnsupportedProbe = probePath;
          }
          continue;
        }
        if (!prediction.moved) continue;
        const next = {
          x: current.x + prediction.deltaX,
          y: current.y + prediction.deltaY,
          hasKey: prediction.nextHasKey,
          path: [...current.path, action]
        };
        if (next.x < 0 || next.y < 0 || next.x >= SIZE || next.y >= SIZE) continue;
        const key = stateKey(next);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push(next);
        }
      }
    }
    if (nearestUnsupportedProbe?.length) {
      this.lastActionWasUnsupportedProbe = true;
      return nearestUnsupportedProbe[0];
    }
    return null;
  }

  actAndLearn(environment, action) {
    const observation = environment.observe();
    const result = environment.step(action);
    this.observeAndLearn(observation, action, result);
    return result;
  }

  close() { this.store.close(); }
}

function stateKey(state) {
  return state.x + ',' + state.y + ',' + (state.hasKey ? 1 : 0);
}

export function exploreEpisode(agent, seed, budget = 180, mechanism = 'standard') {
  const environment = new KeyLockEnvironment({ seed, mechanism });
  const random = rng(seed ^ 0x9e3779b9);
  while (!environment.done && environment.steps < budget) {
    const action = ACTIONS[Math.floor(random() * ACTIONS.length)];
    agent.actAndLearn(environment, action);
  }
  agent.store.recordRun('random-exploration', seed, environment.done, environment.steps);
  return { success: environment.done, steps: environment.steps };
}

export function solveEpisode(agent, seed, budget = 80, mechanism = 'standard') {
  const environment = new KeyLockEnvironment({ seed, mechanism });
  let replans = 0;
  while (!environment.done && environment.steps < budget) {
    const observation = environment.observe();
    const path = agent.plan(observation);
    if (!path || path.length === 0) break;
    replans++;
    const result = agent.actAndLearn(environment, path[0]);
    if (!result.moved && replans > budget) break;
  }
  agent.store.recordRun('learned-model-planner', seed, environment.done, environment.steps);
  return {
    success: environment.done,
    steps: environment.steps,
    replans,
    stopReason: environment.done ? 'goal-reached' : 'no-supported-plan-or-budget-exhausted'
  };
}

export function solveFrozenEpisode(agent, seed, budget = 100, mechanism = 'standard') {
  const environment = new KeyLockEnvironment({ seed, mechanism });
  let replans = 0;
  while (!environment.done && environment.steps < budget) {
    const path = agent.plan(environment.observe());
    if (!path?.length) break;
    replans++;
    environment.step(path[0]);
  }
  return {
    success: environment.done,
    steps: environment.steps,
    replans,
    stopReason: environment.done ? 'goal-reached' : 'no-supported-plan-or-budget-exhausted'
  };
}

export function solvePartialEpisode(agent, seed, budget = 180, visibilityRadius = 1) {
  const environment = new KeyLockEnvironment({ seed, visibilityRadius });
  let actionsTaken = 0;
  let frontierProbes = 0;
  while (!environment.done && environment.steps < budget) {
    const observation = environment.observe();
    const action = agent.nextAction(observation);
    if (!action) break;
    if (agent.lastActionWasFrontier) frontierProbes++;
    agent.actAndLearn(environment, action);
    actionsTaken++;
  }
  agent.store.recordRun('partial-observation-map-learning', seed, environment.done, environment.steps);
  return {
    success: environment.done,
    steps: environment.steps,
    actionsTaken,
    frontierProbes,
    stopReason: environment.done ? 'goal-reached' : 'no-reachable-frontier-or-budget-exhausted'
  };
}

function rememberVisibleTiles(knownGrid, observation) {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (observation.grid[y][x] !== '?') knownGrid[y][x] = observation.grid[y][x];
    }
  }
}

function conventionalKnownMapPath(observation, knownGrid) {
  const start = { ...observation.position, hasKey: observation.hasKey, path: [] };
  const queue = [start];
  const visited = new Set([stateKey(start)]);
  let nearestFrontier = null;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.x === observation.goal.x && current.y === observation.goal.y && current.hasKey) {
      return current.path;
    }
    for (const action of ACTIONS) {
      const [dx, dy] = DELTA[action];
      const x = current.x + dx;
      const y = current.y + dy;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const tile = knownGrid[y][x];
      if (tile === '?') {
        if (nearestFrontier === null) nearestFrontier = [...current.path, action];
        continue;
      }
      if (tile === '#' || (tile === 'D' && !current.hasKey)) continue;
      const next = {
        x, y, hasKey: current.hasKey || tile === 'K',
        path: [...current.path, action]
      };
      const key = stateKey(next);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(next);
      }
    }
  }
  return nearestFrontier;
}

// Conventional partial-observation baseline: same radius-limited sensor and
// feedback, an incrementally built map, and ordinary one-cell BFS movement.
// It does not use the learned transition model or hidden simulator state.
export function solvePartialBfsBaseline(seed, budget = 180, visibilityRadius = 1) {
  const environment = new KeyLockEnvironment({ seed, visibilityRadius });
  const knownGrid = Array.from({ length: SIZE }, () => Array(SIZE).fill('?'));
  let frontierProbes = 0;
  while (!environment.done && environment.steps < budget) {
    const observation = environment.observe();
    rememberVisibleTiles(knownGrid, observation);
    const path = conventionalKnownMapPath(observation, knownGrid);
    if (!path?.length) break;
    const action = path[0];
    const [dx, dy] = DELTA[action];
    const attemptedX = observation.position.x + dx;
    const attemptedY = observation.position.y + dy;
    if (attemptedX >= 0 && attemptedY >= 0 && attemptedX < SIZE && attemptedY < SIZE &&
        knownGrid[attemptedY][attemptedX] === '?') frontierProbes++;
    const result = environment.step(action);
    if (attemptedX >= 0 && attemptedY >= 0 && attemptedX < SIZE && attemptedY < SIZE) {
      knownGrid[attemptedY][attemptedX] = result.target;
    }
    rememberVisibleTiles(knownGrid, result.observation);
  }
  return {
    success: environment.done,
    steps: environment.steps,
    frontierProbes,
    stopReason: environment.done ? 'goal-reached' : 'no-known-route-or-frontier'
  };
}

export function noLearningBaseline(seed, budget = 80) {
  const agent = new KeyLockAgent(':memory:');
  const environment = new KeyLockEnvironment({ seed });
  const path = agent.plan(environment.observe());
  agent.close();
  return {
    success: false,
    steps: 0,
    stopReason: path === null ? 'no-supported-transition-model' : 'unexpected-initial-plan'
  };
}

export function randomBaseline(seed, budget = 80) {
  const environment = new KeyLockEnvironment({ seed });
  const random = rng(seed ^ 0x85ebca6b);
  while (!environment.done && environment.steps < budget) {
    environment.step(ACTIONS[Math.floor(random() * ACTIONS.length)]);
  }
  return { success: environment.done, steps: environment.steps };
}

export function evaluateFrozenModel(agent, seeds = 2001, episodes = 20, budget = 80) {
  let samples = 0;
  let supported = 0;
  let correct = 0;
  let confidenceSum = 0;
  let supportSum = 0;
  const bins = Array.from({ length: 10 }, () => ({ count: 0, confidence: 0, correct: 0 }));
  for (let i = 0; i < episodes; i++) {
    const seed = seeds + i;
    const environment = new KeyLockEnvironment({ seed });
    const random = rng(seed ^ 0xc2b2ae35);
    while (!environment.done && environment.steps < budget) {
      const observation = environment.observe();
      const action = ACTIONS[Math.floor(random() * ACTIONS.length)];
      const targetTile = targetAt(observation, action);
      const prediction = agent.model.predict({ targetTile, hasKey: observation.hasKey, action });
      const result = environment.step(action);
      samples++;
      if (prediction?.supported) {
        supported++;
        const isCorrect = prediction.moved === result.moved &&
          prediction.nextHasKey === result.observation.hasKey;
        if (isCorrect) correct++;
        confidenceSum += prediction.confidence;
        supportSum += prediction.support;
        const binIndex = Math.min(9, Math.floor(prediction.confidence * 10));
        bins[binIndex].count++;
        bins[binIndex].confidence += prediction.confidence;
        bins[binIndex].correct += isCorrect ? 1 : 0;
      }
    }
  }
  const calibrationError = bins.reduce((sum, bin) => {
    if (!bin.count) return sum;
    const accuracy = bin.correct / bin.count;
    const confidence = bin.confidence / bin.count;
    return sum + (bin.count / Math.max(1, supported)) * Math.abs(accuracy - confidence);
  }, 0);
  return {
    samples,
    supported,
    unsupported: samples - supported,
    supportCoverage: samples ? supported / samples : 0,
    supportedAccuracy: supported ? correct / supported : null,
    meanConfidence: supported ? confidenceSum / supported : null,
    expectedCalibrationError: calibrationError,
    meanSupport: supported ? supportSum / supported : null,
    bins: bins.map((bin, index) => ({
      lower: index / 10, upper: (index + 1) / 10,
      count: bin.count,
      accuracy: bin.count ? bin.correct / bin.count : null,
      confidence: bin.count ? bin.confidence / bin.count : null
    })).filter(bin => bin.count > 0)
  };
}

// Conventional reactive baseline: reduce Manhattan distance to the goal without
// a learned transition model or a representation of the key-before-door dependency.
export function greedyGoalBaseline(seed, budget = 80) {
  const environment = new KeyLockEnvironment({ seed });
  while (!environment.done && environment.steps < budget) {
    const observation = environment.observe();
    const ranked = ACTIONS.map(action => {
      const [dx, dy] = DELTA[action];
      return { action, distance: Math.abs(observation.goal.x - (observation.position.x + dx)) + Math.abs(observation.goal.y - (observation.position.y + dy)) };
    }).sort((a, b) => a.distance - b.distance || ACTIONS.indexOf(a.action) - ACTIONS.indexOf(b.action));
    environment.step(ranked[0].action);
  }
  return { success: environment.done, steps: environment.steps };
}

// Full-information BFS oracle: sees the complete grid and is given the key-before-door
// transition rule. It is a conventional optimal-path reference, not a fair-information
// learner baseline. Its privilege is stated explicitly in every benchmark report.
export function shortestPathBaseline(seed, budget = 80, mechanism = 'standard') {
  const environment = new KeyLockEnvironment({ seed, mechanism });
  const observation = environment.observe();
  const start = { ...observation.position, hasKey: observation.hasKey, path: [] };
  const queue = [start];
  const visited = new Set([stateKey(start)]);
  let path = null;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.x === observation.goal.x && current.y === observation.goal.y && current.hasKey) {
      path = current.path;
      break;
    }
    for (const action of ACTIONS) {
      const [dx, dy] = DELTA[action];
      const x = current.x + dx;
      const y = current.y + dy;
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const tile = observation.grid[y][x];
      const canEnter = candidate => candidate !== '#' && !(candidate === 'D' && !current.hasKey);
      if (!canEnter(tile)) continue;
      let nextX = x;
      let nextY = y;
      let landedTile = tile;
      if (tile === '>') {
        const pushedX = x + 1;
        if (pushedX < SIZE && canEnter(observation.grid[y][pushedX])) {
          nextX = pushedX;
          landedTile = observation.grid[y][pushedX];
        }
      }
      const next = {
        x: nextX, y: nextY,
        hasKey: current.hasKey || tile === 'K' || landedTile === 'K',
        path: [...current.path, action]
      };
      const key = stateKey(next);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push(next);
    }
  }
  if (!path || path.length > budget) return { success: false, steps: Math.min(path?.length ?? budget, budget), stopReason: 'no-path-or-budget' };
  for (const action of path) environment.step(action);
  return { success: environment.done, steps: environment.steps, optimalPathLength: path.length };
}

function pairedStepComparison(learned, oracle) {
  const paired = learned.map((row, index) => ({ learned: row, oracle: oracle[index] }))
    .filter(pair => pair.learned.success && pair.oracle.success);
  const differences = paired.map(pair => pair.learned.steps - pair.oracle.steps);
  if (!differences.length) {
    return { pairedEpisodes: 0, unpairedEpisodes: learned.length, meanExtraActions: null,
      medianExtraActions: null, betterThanOracle: 0, equalToOracle: 0, worseThanOracle: 0,
      bootstrap95PercentileCI: null };
  }
  const mean = differences.reduce((sum, value) => sum + value, 0) / differences.length;
  const sorted = [...differences].sort((a, b) => a - b);
  const random = rng(0x4d325041);
  const bootMeans = [];
  for (let sample = 0; sample < 2000; sample++) {
    let total = 0;
    for (let i = 0; i < differences.length; i++) {
      total += differences[Math.floor(random() * differences.length)];
    }
    bootMeans.push(total / differences.length);
  }
  bootMeans.sort((a, b) => a - b);
  return {
    pairedEpisodes: differences.length,
    unpairedEpisodes: learned.length - differences.length,
    meanExtraActions: mean,
    medianExtraActions: sorted[Math.floor(sorted.length / 2)],
    betterThanOracle: differences.filter(value => value < 0).length,
    equalToOracle: differences.filter(value => value === 0).length,
    worseThanOracle: differences.filter(value => value > 0).length,
    bootstrap95PercentileCI: [
      bootMeans[Math.floor(bootMeans.length * 0.025)],
      bootMeans[Math.min(bootMeans.length - 1, Math.floor(bootMeans.length * 0.975))]
    ]
  };
}

export function runBenchmark({ databasePath, trainingSeeds = 24, evaluationSeeds = 20 } = {}) {
  const agent = new KeyLockAgent(databasePath);
  const training = [];
  for (let seed = 1; seed <= trainingSeeds; seed++) training.push(exploreEpisode(agent, seed));
  const trainingContexts = agent.model.contextCount;
  const trainingExperiences = agent.store.experienceCount;
  agent.close();

  // Prove the evaluation process uses the persisted model, not an in-memory object.
  const restored = new KeyLockAgent(databasePath);
  // Frozen-model calibration/support evaluation uses disjoint seeds and does not update the model.
  const uncertainty = evaluateFrozenModel(restored, 2001, 20, 80);
  const learned = [];
  const random = [];
  const greedy = [];
  const noLearning = [];
  const shortestPath = [];
  for (let i = 0; i < evaluationSeeds; i++) {
    const seed = 1001 + i;
    learned.push(solveEpisode(restored, seed));
    random.push(randomBaseline(seed));
    greedy.push(greedyGoalBaseline(seed));
    noLearning.push(noLearningBaseline(seed));
    shortestPath.push(shortestPathBaseline(seed));
  }
  const partialObservation = [];
  const partialObservationOracle = [];
  const partialObservationBfs = [];
  for (let i = 0; i < evaluationSeeds; i++) {
    const seed = 3001 + i;
    partialObservation.push(solvePartialEpisode(restored, seed, 180, 1));
    partialObservationOracle.push(shortestPathBaseline(seed, 180));
    partialObservationBfs.push(solvePartialBfsBaseline(seed, 180, 1));
  }
  const conveyorAdaptation = [];
  for (let seed = 5001; seed <= 5012; seed++) {
    const environment = new KeyLockEnvironment({ seed, mechanism: 'conveyor' });
    for (const action of ['right', 'right', 'right']) {
      if (environment.done) break;
      restored.actAndLearn(environment, action);
    }
    conveyorAdaptation.push({ seed, observedDisplacement: restored.model.predict({
      targetTile: '>', hasKey: false, action: 'right'
    }) });
  }
  restored.close();

  const adapted = new KeyLockAgent(databasePath);
  const changedMechanism = [];
  const changedMechanismOracle = [];
  for (let i = 0; i < evaluationSeeds; i++) {
    const seed = 6001 + i;
    changedMechanism.push(solveFrozenEpisode(adapted, seed, 100, 'conveyor'));
    changedMechanismOracle.push(shortestPathBaseline(seed, 100, 'conveyor'));
  }
  const experienceCountAfterEvaluation = adapted.store.experienceCount;
  adapted.close();

  const rate = rows => rows.filter(row => row.success).length / rows.length;
  const meanSteps = rows => rows.reduce((sum, row) => sum + row.steps, 0) / rows.length;
  return {
    training: {
      episodes: training.length,
      successes: training.filter(row => row.success).length,
      contextsLearned: trainingContexts,
      experiences: trainingExperiences
    },
    restart: {
      restoredContexts: trainingContexts,
      experiencesBeforeEvaluation: trainingExperiences,
      experiencesAfterEvaluation: experienceCountAfterEvaluation,
      evaluationAddedExperiences: experienceCountAfterEvaluation - trainingExperiences
    },
    seedPartitions: {
      training: { first: 1, last: trainingSeeds },
      decisionEvaluation: { first: 1001, last: 1000 + evaluationSeeds },
      frozenModelCalibration: { first: 2001, last: 2020 },
      partialObservationEvaluation: { first: 3001, last: 3000 + evaluationSeeds },
      changedMechanismAdaptation: { first: 5001, last: 5012 },
      changedMechanismEvaluation: { first: 6001, last: 6000 + evaluationSeeds }
    },
    uncertainty,
    changedMechanism: {
      mechanism: 'conveyor: entering > pushes the agent one additional cell to the right when traversable',
      adaptationEpisodes: conveyorAdaptation.length,
      adaptationInteractions: conveyorAdaptation.length * 3,
      learnedRightwardDisplacement: conveyorAdaptation[conveyorAdaptation.length - 1]?.observedDisplacement ?? null,
      evaluation: changedMechanism,
      successRate: rate(changedMechanism),
      meanSteps: meanSteps(changedMechanism),
      fullInformationOracleSuccessRate: rate(changedMechanismOracle),
      fullInformationOracleMeanSteps: meanSteps(changedMechanismOracle),
      pairedActionOverhead: pairedStepComparison(changedMechanism, changedMechanismOracle)
    },
    partialObservation: {
      visibilityRadius: 1,
      conventionalBaseline: {
        name: 'incremental map + one-cell symbolic BFS',
        sameSensorRadius: 1,
        sameGoalCoordinates: true,
        learnedDynamics: false,
        evaluation: partialObservationBfs,
        successRate: rate(partialObservationBfs),
        meanSteps: meanSteps(partialObservationBfs),
        pairedLearnedVsConventional: pairedStepComparison(partialObservation, partialObservationBfs)
      },
      mapMemory: 'Per-episode SQLite map tiles accumulated from local observations and attempted-cell feedback.',
      evaluation: partialObservation,
      successRate: rate(partialObservation),
      meanSteps: meanSteps(partialObservation),
      meanFrontierProbes: partialObservation.reduce((sum, row) => sum + row.frontierProbes, 0) / partialObservation.length,
      fullInformationOracleSuccessRate: rate(partialObservationOracle),
      fullInformationOracleMeanSteps: meanSteps(partialObservationOracle),
      pairedExplorationOverhead: pairedStepComparison(partialObservation, partialObservationOracle)
    },
    baselineDisclosure: {
      shortestPath: 'Full-information BFS sees the complete grid and is given the key-before-door rule. It is an optimal-path oracle, not an equal-information learned baseline.',
      learnedPlanner: 'Learns local action-conditioned transitions from prior interaction and plans only over supported learned transitions.',
      partialObservationBfs: 'Receives the same radius-limited observations, attempted-cell feedback and goal coordinates. It incrementally builds a map and uses conventional one-cell symbolic BFS with known key/door semantics; it does not use a learned transition model. This baseline has a stronger prior for ordinary grid movement, which is disclosed.'
    },
    evaluation: {
      episodes: evaluationSeeds,
      learnedSuccessRate: rate(learned),
      randomSuccessRate: rate(random),
      greedyGoalSuccessRate: rate(greedy),
      noLearningSuccessRate: rate(noLearning),
      shortestPathSuccessRate: rate(shortestPath),
      learnedMeanSteps: meanSteps(learned),
      randomMeanSteps: meanSteps(random),
      greedyGoalMeanSteps: meanSteps(greedy),
      noLearningMeanSteps: meanSteps(noLearning),
      shortestPathMeanSteps: meanSteps(shortestPath),
      learnedVsShortestPath: pairedStepComparison(learned, shortestPath),
      shortestPathEpisodes: shortestPath,
      learnedEpisodes: learned,
      randomEpisodes: random,
      greedyGoalEpisodes: greedy,
      noLearningEpisodes: noLearning
    }
  };
}
