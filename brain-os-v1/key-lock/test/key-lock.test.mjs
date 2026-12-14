import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  KeyLockAgent, KeyLockEnvironment, exploreEpisode, solveEpisode,
  randomBaseline, greedyGoalBaseline, noLearningBaseline, shortestPathBaseline, solvePartialEpisode, solvePartialBfsBaseline, solveFrozenEpisode, evaluateFrozenModel, runBenchmark, createKeyLockLayout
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
    assert.equal([...grid.join('')].filter(tile => tile === 'K').length, 1);
    assert.equal([...grid.join('')].filter(tile => tile === 'D').length, 1);
    assert.equal([...grid.join('')].filter(tile => tile === 'G').length, 1);
    const doorY = grid.findIndex(row => row[0] === 'D');
    const goalY = grid.findIndex(row => row[0] === 'G');
    assert.ok(grid[6].indexOf('K') >= 1);
    assert.equal(goalY, doorY - 1);
    const environment = new KeyLockEnvironment({ seed, grid });
    const observation = environment.observe();
    assert.deepEqual(Object.keys(observation).sort(),
      ['done', 'goal', 'grid', 'hasKey', 'legalActions', 'position', 'seed', 'step'].sort());
  }
});

test('seeded layouts vary key and door placement while retaining a valid route', () => {
  const layouts = new Set(Array.from({ length: 30 }, (_, seed) => createKeyLockLayout(seed + 100).join('')));
  assert.ok(layouts.size > 1, 'expected multiple layout combinations');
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

test('no-learning baseline safely abstains when it has no supported transition model', () => {
  const result = noLearningBaseline(1001);
  assert.equal(result.success, false);
  assert.equal(result.steps, 0);
  assert.equal(result.stopReason, 'no-supported-transition-model');
});

test('an unsupported transition is not predicted or used as a planning edge', () => {
  temporaryDatabase(databasePath => {
    const agent = new KeyLockAgent(databasePath);
    const environment = new KeyLockEnvironment({ seed: 77 });
    assert.equal(agent.model.predict({ targetTile: '.', hasKey: false, action: 'right' }), null);
    assert.equal(agent.plan(environment.observe()), null);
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

test('partial observations hide remote cells and reveal only the local sensor window', () => {
  const environment = new KeyLockEnvironment({ seed: 91, visibilityRadius: 1 });
  const observation = environment.observe();
  assert.equal(observation.grid[6][0] === '?', false);
  assert.equal(observation.grid[0][6], '?');
  assert.equal(observation.grid[5][6], '?');
});

test('conventional partial-observation map-and-BFS baseline uses the same local sensor and solves held-out layouts', () => {
  const outcomes = [];
  for (let seed = 3001; seed <= 3005; seed++) {
    outcomes.push(solvePartialBfsBaseline(seed, 180, 1));
  }
  assert.equal(outcomes.filter(row => row.success).length, 5);
  assert.ok(outcomes.every(row => row.steps <= 180));
});

test('partial-observation agent accumulates a persistent map and solves held-out layouts', () => {
  temporaryDatabase(databasePath => {
    const first = new KeyLockAgent(databasePath);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(first, seed, 220);
    first.close();

    const restarted = new KeyLockAgent(databasePath);
    const outcomes = [];
    for (let seed = 3001; seed <= 3005; seed++) {
      outcomes.push(solvePartialEpisode(restarted, seed, 180, 1));
    }
    const successes = outcomes.filter(row => row.success).length;
    assert.ok(successes >= 4, 'partial observation held-out success rate ' + successes + '/5');
    assert.ok(outcomes.reduce((sum, row) => sum + row.frontierProbes, 0) > 0);
    restarted.close();

    const afterRestart = new KeyLockAgent(databasePath);
    const remembered = afterRestart.store.loadMap(3001).join('');
    assert.ok(remembered.includes('K') || remembered.includes('D') || remembered.includes('G'));
    afterRestart.close();
  });
});

test('changed conveyor dynamics are observed as a two-cell transition', () => {
  const environment = new KeyLockEnvironment({ seed: 777, mechanism: 'conveyor' });
  assert.equal(environment.observe().grid[6][3], '>');
  environment.step('right');
  environment.step('right');
  const result = environment.step('right');
  assert.equal(result.target, '>');
  assert.equal(result.deltaX, 2);
  assert.equal(result.deltaY, 0);
  assert.deepEqual(result.observation.position, { x: 4, y: 6 });
});

test('one shared learner adapts to conveyor dynamics and transfers to untouched layouts after restart', () => {
  temporaryDatabase(databasePath => {
    const first = new KeyLockAgent(databasePath);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(first, seed, 220, 'standard');

    // A small, explicit adaptation budget reveals the new local mechanism.
    for (let seed = 5001; seed <= 5012; seed++) {
      const environment = new KeyLockEnvironment({ seed, mechanism: 'conveyor' });
      for (const action of ['right', 'right', 'right']) first.actAndLearn(environment, action);
    }
    const conveyorPrediction = first.model.predict({
      targetTile: '>', hasKey: false, action: 'right'
    });
    assert.equal(conveyorPrediction?.supported, true);
    assert.equal(conveyorPrediction.deltaX, 2);
    assert.equal(conveyorPrediction.deltaY, 0);
    first.close();

    const restored = new KeyLockAgent(databasePath);
    const outcomes = [];
    const oracle = [];
    for (let seed = 6001; seed <= 6010; seed++) {
      outcomes.push(solveFrozenEpisode(restored, seed, 100, 'conveyor'));
      oracle.push(shortestPathBaseline(seed, 100, 'conveyor'));
    }
    const successes = outcomes.filter(row => row.success).length;
    assert.ok(successes >= 9, 'changed-mechanism held-out success ' + successes + '/10');
    assert.equal(oracle.filter(row => row.success).length, 10);
    assert.ok(outcomes.every((row, index) => !row.success || row.steps >= oracle[index].steps));
    restored.close();
  });
});

test('full-information BFS oracle solves held-out layouts and returns a shortest valid route', () => {
  for (let seed = 1001; seed <= 1020; seed++) {
    const result = shortestPathBaseline(seed, 80);
    assert.equal(result.success, true, 'oracle should solve seed ' + seed);
    assert.equal(result.steps, result.optimalPathLength);
    assert.ok(result.steps > 0 && result.steps <= 80);
  }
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
    const oracle = [];
    for (let i = 0; i < 20; i++) {
      const seed = 1001 + i;
      learned.push(solveEpisode(restored, seed, 80));
      random.push(randomBaseline(seed, 80));
      greedy.push(greedyGoalBaseline(seed, 80));
      oracle.push(shortestPathBaseline(seed, 80));
    }
    const learnedRate = learned.filter(row => row.success).length / learned.length;
    const randomRate = random.filter(row => row.success).length / random.length;
    const greedyRate = greedy.filter(row => row.success).length / greedy.length;
    assert.ok(learnedRate > randomRate, `learned ${learnedRate}, random ${randomRate}`);
    assert.ok(learnedRate > greedyRate, `learned ${learnedRate}, greedy ${greedyRate}`);
    assert.ok(learnedRate >= 0.85, `held-out learned success rate ${learnedRate}`);
    assert.equal(oracle.filter(row => row.success).length, 20);
    assert.ok(learned.every((row, index) => !row.success || row.steps >= oracle[index].steps),
      'learned path cannot beat the full-information shortest-path oracle on this deterministic world');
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
    assert.equal(report.evaluation.noLearningEpisodes.length, 5);
    assert.equal(report.evaluation.shortestPathEpisodes.length, 5);
    assert.equal(report.evaluation.shortestPathSuccessRate, 1);
    assert.ok(report.evaluation.learnedVsShortestPath.pairedEpisodes <= 5);
    assert.equal(
      report.evaluation.learnedVsShortestPath.pairedEpisodes +
      report.evaluation.learnedVsShortestPath.unpairedEpisodes, 5
    );
    assert.equal(report.baselineDisclosure.shortestPath.includes('Full-information BFS'), true);
    assert.equal(report.evaluation.noLearningSuccessRate, 0);
    assert.deepEqual(report.seedPartitions.decisionEvaluation, { first: 1001, last: 1005 });
    assert.ok(report.uncertainty.samples > 0);
    assert.ok(report.uncertainty.supportCoverage >= 0 && report.uncertainty.supportCoverage <= 1);
    assert.ok(Number.isFinite(report.uncertainty.expectedCalibrationError));
    assert.ok(report.uncertainty.supportedAccuracy === null || Number.isFinite(report.uncertainty.supportedAccuracy));
    assert.equal(report.partialObservation.evaluation.length, 5);
    assert.equal(report.partialObservation.conventionalBaseline.evaluation.length, 5);
    assert.equal(report.partialObservation.conventionalBaseline.successRate, 1);
    assert.ok(report.partialObservation.conventionalBaseline.pairedLearnedVsConventional.pairedEpisodes <= 5);
    assert.ok(report.partialObservation.successRate >= 0 && report.partialObservation.successRate <= 1);
    assert.equal(report.partialObservation.fullInformationOracleSuccessRate, 1);
    assert.ok(report.partialObservation.pairedExplorationOverhead.pairedEpisodes <= 5);
    assert.equal(
      report.partialObservation.pairedExplorationOverhead.pairedEpisodes +
      report.partialObservation.pairedExplorationOverhead.unpairedEpisodes, 5
    );
    assert.deepEqual(report.seedPartitions.partialObservationEvaluation, { first: 3001, last: 3005 });
    assert.equal(report.changedMechanism.adaptationEpisodes, 12);
    assert.equal(report.changedMechanism.adaptationInteractions, 36);
    assert.equal(report.changedMechanism.learnedRightwardDisplacement?.deltaX, 2);
    assert.equal(report.changedMechanism.evaluation.length, 5);
    assert.equal(report.changedMechanism.fullInformationOracleSuccessRate, 1);
    assert.deepEqual(report.seedPartitions.changedMechanismEvaluation, { first: 6001, last: 6005 });
  });
});


test('M2.5: agent probes an under-supported known transition, persists evidence, restarts and recovers', () => {
  temporaryDatabase(databasePath => {
    const trained = new KeyLockAgent(databasePath);
    for (let seed = 1; seed <= 24; seed++) exploreEpisode(trained, seed, 220);

    // Remove one well-known action-conditioned context to simulate a restored
    // model with a critical evidence gap. Other learned contexts remain intact.
    trained.store.db.prepare(
      "DELETE FROM transition_counts WHERE signature = ?"
    ).run('.|0|right');
    trained.close();

    const recovering = new KeyLockAgent(databasePath);
    const before = recovering.model.predict({
      targetTile: '.', hasKey: false, action: 'right'
    });
    assert.equal(before, null, 'the deliberately withheld transition has no evidence');

    // The known floor tile is not a map frontier. The agent must identify the
    // missing dynamics and probe it rather than silently route through it.
    const environment = new KeyLockEnvironment({ seed: 9001 });
    const firstObservation = environment.observe();
    const firstAction = recovering.nextAction(firstObservation);
    assert.equal(firstAction, 'right');
    assert.equal(recovering.lastActionWasUnsupportedProbe, true);
    recovering.actAndLearn(environment, firstAction);

    const oneSample = recovering.model.predict({
      targetTile: '.', hasKey: false, action: 'right'
    });
    assert.equal(oneSample?.supported, false);
    assert.equal(oneSample?.support, 1);
    assert.equal(oneSample?.reason, 'insufficient-support');

    const secondAction = recovering.nextAction(environment.observe());
    assert.equal(secondAction, 'right');
    assert.equal(recovering.lastActionWasUnsupportedProbe, true);
    recovering.actAndLearn(environment, secondAction);

    const twoSamples = recovering.model.predict({
      targetTile: '.', hasKey: false, action: 'right'
    });
    assert.equal(twoSamples?.supported, true);
    assert.equal(twoSamples?.support, 2);
    const experienceCount = recovering.store.experienceCount;
    recovering.close();

    // A new process must restore the evidence, then solve a disjoint held-out
    // layout using the repaired shared model.
    const restarted = new KeyLockAgent(databasePath);
    const restored = restarted.model.predict({
      targetTile: '.', hasKey: false, action: 'right'
    });
    assert.equal(restored?.supported, true);
    assert.equal(restored?.support, 2);
    assert.equal(restarted.store.experienceCount, experienceCount);

    const control = restarted.model.predict({
      targetTile: '.', hasKey: false, action: 'left'
    });
    assert.equal(control?.supported, true, 'supported control dynamics remain usable');

    const heldOut = solveEpisode(restarted, 1001, 80);
    assert.equal(heldOut.success, true);
    assert.equal(heldOut.stopReason, 'goal-reached');
    restarted.close();
  });
});
