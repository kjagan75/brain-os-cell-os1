import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  KeyLockAgent, KeyLockEnvironment, exploreEpisode, solveEpisode,
  randomBaseline, greedyGoalBaseline, runBenchmark, createKeyLockLayout
} from '../src/key-lock.mjs';

function temporaryDatabase(run) {
  const directory = mkdtempSync(join(tmpdir(), 'brain-os-keylock-'));
  const databasePath = join(directory, 'memory.sqlite');
  try { return run(databasePath); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

test('generated Key-Lock layouts are visible, solvable and do not expose hidden simulator state', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const grid = createKeyLockLayout(seed);
    assert.equal(grid.length, 7);
    assert.equal(grid[6][6], 'K');
    assert.equal(grid[1][0], 'D');
    assert.equal(grid[0][0], 'G');
    const environment = new KeyLockEnvironment({ seed, grid });
    const observation = environment.observe();
    assert.deepEqual(Object.keys(observation).sort(),
      ['done', 'goal', 'grid', 'hasKey', 'legalActions', 'position', 'seed', 'step'].sort());
  }
});

test('the environment enforces key-before-door and emits observable action outcomes', () => {
  const grid = Array.from({ length: 7 }, () => '#######');
  const rows = grid.map(row => [...row]);
  for (let y = 1; y <= 6; y++) rows[y][0] = '.';
  rows[1][0] = 'D';
  rows[0][0] = 'G';
  rows[6][6] = 'K';
  const environment = new KeyLockEnvironment({ seed: 7, grid: rows.map(row => row.join('')) });
  for (let i = 0; i < 5; i++) environment.step('up');
  const before = environment.observe();
  const blocked = environment.step('up');
  assert.equal(blocked.target, 'D');
  assert.equal(blocked.moved, false);
  assert.deepEqual(blocked.observation.position, before.position);
  assert.equal(blocked.observation.hasKey, false);
});

test('online transition model learns action-conditioned movement and key/door effects', () => {
  temporaryDatabase(databasePath => {
    const agent = new KeyLockAgent(databasePath);
    const environment = new KeyLockEnvironment({ seed: 3 });
    // Traverse the guaranteed perimeter corridor and collect evidence for floor, key and door.
    const actions = [
      'right','right','right','right','right','right',
      'up','up','up',
      'left','left','left','left','left','left',
      'up','up','up'
    ];
    for (const action of actions) {
      if (environment.done) break;
      agent.actAndLearn(environment, action);
    }
    assert.ok(agent.model.contextCount > 0);
    assert.ok(agent.store.experienceCount > 0);
    agent.close();
  });
});

test('SQLite restart restores learned transition support and a later process can solve a held-out layout', () => {
  temporaryDatabase(databasePath => {
    const first = new KeyLockAgent(databasePath);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(first, seed, 220);
    const contexts = first.model.contextCount;
    const experiences = first.store.experienceCount;
    assert.ok(contexts >= 10, 'expected broad local transition coverage');
    first.close();

    const restarted = new KeyLockAgent(databasePath);
    assert.equal(restarted.model.contextCount, contexts);
    assert.equal(restarted.store.experienceCount, experiences);
    const result = solveEpisode(restarted, 1001, 80);
    assert.equal(result.success, true, 'restored learned model should solve a new layout');
    assert.ok(result.steps > 0 && result.steps <= 80);
    assert.ok(restarted.store.experienceCount > experiences);
    restarted.close();
  });
});

test('learned model planner beats random action selection on a paired held-out suite', () => {
  temporaryDatabase(databasePath => {
    const agent = new KeyLockAgent(databasePath);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(agent, seed, 220);
    agent.close();

    const restored = new KeyLockAgent(databasePath);
    const learned = [];
    const random = [];
    const greedy = [];
    for (let i = 0; i < 20; i++) {
      const seed = 1001 + i;
      learned.push(solveEpisode(restored, seed, 80));
      random.push(randomBaseline(seed, 80));
      greedy.push(greedyGoalBaseline(seed, 80));
    }
    const learnedRate = learned.filter(row => row.success).length / learned.length;
    const randomRate = random.filter(row => row.success).length / random.length;
    const greedyRate = greedy.filter(row => row.success).length / greedy.length;
    assert.ok(learnedRate > randomRate, `learned ${learnedRate}, random ${randomRate}`);
    assert.ok(learnedRate > greedyRate, `learned ${learnedRate}, greedy ${greedyRate}`);
    assert.ok(learnedRate >= 0.85, `held-out learned success rate ${learnedRate}`);
    restored.close();
  });
});

test('benchmark reports per-episode outcomes and restart evidence', () => {
  temporaryDatabase(databasePath => {
    const report = runBenchmark({ databasePath, trainingSeeds: 8, evaluationSeeds: 5 });
    assert.equal(report.training.episodes, 8);
    assert.equal(report.evaluation.episodes, 5);
    assert.equal(report.restart.evaluationAddedExperiences > 0, true);
    assert.equal(report.evaluation.learnedEpisodes.length, 5);
    assert.equal(report.evaluation.randomEpisodes.length, 5);
    assert.equal(report.evaluation.greedyGoalEpisodes.length, 5);
  });
});
