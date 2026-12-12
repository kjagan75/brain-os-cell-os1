import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { memoryUsage, cpuUsage } from 'node:process';
import { OnlineFeatureDiscovery, candidateFeatures } from './representation-discovery.mjs';
import { ClmSqliteStore } from './clm-sqlite-store.mjs';

const IDS = Object.freeze([0, 1, 2, 3]);
const HELD_OUT = new Set(['0:2', '1:0', '2:3', '3:1']);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

function numericSensors(key, lock) {
  // Two numeric identity bits per object. The first bit defines the hidden
  // family; the second distinguishes identities within that family. The
  // remaining channels are inactive to preserve the established 8-sensor API.
  return [key % 2, Math.floor(key / 2), 0, 0,
    lock % 2, Math.floor(lock / 2), 0, 0];
}

// The environment returns only numeric sensors, action values and scalar outcome.
// Pair IDs and the hidden family-matching rule stay in the evaluator/environment.
export function keyLockObservation(key, lock, action) {
  if (!IDS.includes(key) || !IDS.includes(lock)) throw new Error('unknown key/lock identity');
  if (!Array.isArray(action) || action.length !== 2) throw new Error('action must have two numeric values');
  const interact = action[0] === 1 && action[1] === 0;
  const wait = action[0] === 0 && action[1] === 1;
  if (!interact && !wait) throw new Error('action must be interact [1,0] or wait [0,1]');
  return { x: numericSensors(key, lock), action: action.slice(), y: interact && key % 2 === lock % 2 ? 1 : 0 };
}

function buildPartitions() {
  const trainingPairs = [];
  const heldOutPairs = [];
  for (const key of IDS) for (const lock of IDS) {
    const pair = { key, lock, id: `${key}:${lock}` };
    (HELD_OUT.has(pair.id) ? heldOutPairs : trainingPairs).push(pair);
  }
  // Each identity must occur in both train and held-out data, and each must
  // have positive and negative training outcomes.
  for (const identity of IDS) {
    const trainForKey = trainingPairs.filter(p => p.key === identity);
    const trainForLock = trainingPairs.filter(p => p.lock === identity);
    if (!trainForKey.some(p => p.key % 2 === p.lock % 2) || !trainForKey.some(p => p.key % 2 !== p.lock % 2) ||
        !trainForLock.some(p => p.key % 2 === p.lock % 2) || !trainForLock.some(p => p.key % 2 !== p.lock % 2)) {
      throw new Error(`training coverage failed for identity ${identity}`);
    }
    if (!heldOutPairs.some(p => p.key === identity) || !heldOutPairs.some(p => p.lock === identity)) {
      throw new Error(`held-out coverage failed for identity ${identity}`);
    }
  }
  return { trainingPairs, heldOutPairs };
}

function makeRows(pairs) {
  const rows = [];
  for (const pair of pairs) {
    rows.push(keyLockObservation(pair.key, pair.lock, [1, 0]));
    rows.push(keyLockObservation(pair.key, pair.lock, [0, 1]));
  }
  return rows;
}

function score(model, rows) {
  const errors = rows.map(row => Math.abs(row.y - model.predict(row.x, row.action)));
  return { mae: mean(errors), predictions: rows.map(row => model.predict(row.x, row.action)) };
}

function policyAccuracy(model, pairs) {
  let successes = 0;
  const decisions = [];
  for (const pair of pairs) {
    const x = numericSensors(pair.key, pair.lock);
    const interactScore = model.predict(x, [1, 0]);
    const waitScore = model.predict(x, [0, 1]);
    const action = interactScore >= waitScore ? [1, 0] : [0, 1];
    const outcome = action[0] === 1 && pair.key % 2 === pair.lock % 2 ? 1 : 0;
    successes += outcome;
    decisions.push({ pairId: pair.id, action: action[0] === 1 ? 'interact' : 'wait', interactScore, waitScore, success: outcome === 1 });
  }
  return { accuracy: successes / pairs.length, successes, total: pairs.length, decisions };
}

function fitFixed(rows, indices) {
  const model = new OnlineFeatureDiscovery();
  for (const row of rows) model.accumulate(row.x, row.action, row.y);
  const weights = model.fitSelected(indices);
  return {
    selected: indices,
    predict(x, action) {
      const features = candidateFeatures(x, action);
      return dot(indices.map(index => features[index]), weights);
    }
  };
}

function shuffledRows(rows) {
  const outcomes = rows.map(row => row.y);
  const shifted = outcomes.slice(1).concat(outcomes.slice(0, 1));
  return rows.map((row, i) => ({ x: row.x, action: row.action, y: shifted[i] }));
}

function deterministicRandomFeatures(count) {
  const pool = Array.from({ length: 53 }, (_, i) => i + 11);
  let state = 0x4b4c3031;
  for (let i = pool.length - 1; i > 0; i--) {
    state = (1664525 * state + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [...Array(11).keys(), ...pool.slice(0, Math.max(0, count - 11))];
}

export function runKeyLockEndToEnd({ databasePath = null } = {}) {
  const { trainingPairs, heldOutPairs } = buildPartitions();
  const uniqueTrainingRows = makeRows(trainingPairs);
  // Repeated encounters provide enough evidence for the frozen v0.1.1
  // complexity threshold to select a supported interaction term.
  const trainingEpisodes = 20;
  const trainingRows = Array.from({ length: trainingEpisodes }, () =>
    uniqueTrainingRows.map(row => ({ x: row.x.slice(), action: row.action.slice(), y: row.y }))
  ).flat();
  const heldOutRows = makeRows(heldOutPairs);
  const tempDir = databasePath ? null : mkdtempSync(join(tmpdir(), 'brain-os-key-lock-'));
  const dbPath = databasePath || join(tempDir, 'key-lock.sqlite');
  const heapBefore = memoryUsage().heapUsed;
  const cpuBefore = cpuUsage();
  const started = performance.now();

  let model = new OnlineFeatureDiscovery({ selectionPenalty: 1 });
  let absoluteTrainingError = 0;
  for (const row of trainingRows) {
    const result = model.observe(row.x, row.action, row.y);
    absoluteTrainingError += Math.abs(result.error);
  }
  const trainingMae = absoluteTrainingError / trainingRows.length;
  const trainedSelected = model.selected.slice();
  const trainedUpdates = model.updates;

  const beforeRestart = heldOutRows.map(row => model.predict(row.x, row.action));
  const writer = new ClmSqliteStore(dbPath);
  writer.save(model);
  writer.close();
  const sqliteBytes = statSync(dbPath).size;

  // A new store and learner instance simulate a process restart.
  const reader = new ClmSqliteStore(dbPath);
  const restored = reader.load();
  reader.close();
  if (!restored) throw new Error('SQLite did not restore the learner');
  const afterRestart = heldOutRows.map(row => restored.predict(row.x, row.action));
  const restartMaxAbsDifference = Math.max(...beforeRestart.map((value, i) => Math.abs(value - afterRestart[i])));
  if (restartMaxAbsDifference !== 0) throw new Error(`restart prediction mismatch: ${restartMaxAbsDifference}`);

  // Held-out outcomes are used only by the evaluator. They are never observed
  // by the restored learner or written to its SQLite model.
  const heldOut = score(restored, heldOutRows);
  const transferPolicy = policyAccuracy(restored, heldOutPairs);
  const linear = fitFixed(trainingRows, [...Array(11).keys()]);
  const randomIndices = deterministicRandomFeatures(trainedSelected.length);
  const random = fitFixed(trainingRows, randomIndices);
  const shuffled = fitFixed(shuffledRows(trainingRows), [...Array(11).keys(), ...trainedSelected.filter(i => i >= 11)]);
  const linearHeldOutMae = score(linear, heldOutRows).mae;
  const randomHeldOutMae = score(random, heldOutRows).mae;
  const shuffledHeldOutMae = score(shuffled, heldOutRows).mae;
  const alwaysInteractAccuracy = heldOutPairs.filter(pair => pair.key % 2 === pair.lock % 2).length / heldOutPairs.length;
  const alwaysWaitAccuracy = heldOutPairs.filter(pair => pair.key % 2 !== pair.lock % 2).length / heldOutPairs.length;

  // Verify the restored model can still accept new feedback and update.
  const feedbackRow = keyLockObservation(0, 0, [1, 0]);
  const preFeedbackPrediction = restored.predict(feedbackRow.x, feedbackRow.action);
  const feedback = restored.observe(feedbackRow.x, feedbackRow.action, feedbackRow.y);
  const postFeedbackPrediction = restored.predict(feedbackRow.x, feedbackRow.action);
  const cpuDelta = cpuUsage(cpuBefore);
  const result = {
    experiment: 'BRAIN-OS Key/Lock end-to-end relational transfer',
    status: 'integration demonstration; fixed numeric feature grammar; not CLM v0.1.3 acceptance or AGI evidence',
    learner: 'frozen CLM v0.1.1 OnlineFeatureDiscovery',
    lifecycle: ['numeric-observation', 'prediction', 'outcome-feedback', 'prediction-error', 'model-update', 'SQLite-save', 'fresh-instance-restart', 'prediction-recovery', 'held-out-transfer', 'post-restart-learning'],
    partition: {
      trainingPairCount: trainingPairs.length,
      heldOutPairCount: heldOutPairs.length,
      trainingPairIds: trainingPairs.map(pair => pair.id),
      heldOutPairIds: heldOutPairs.map(pair => pair.id),
      uniqueTrainingRows: uniqueTrainingRows.length,
      trainingEpisodes,
      trainingRows: trainingRows.length,
      heldOutRows: heldOutRows.length,
      identityCoverageVerified: true
    },
    learning: {
      trainingMae,
      trainingUpdates: trainedUpdates,
      selectedFeatureCount: trainedSelected.length,
      selectedFeatures: trainedSelected,
      retainedObservationRows: restored.retainedObservationRows
    },
    restart: {
      restoredUpdates: restored.updates,
      predictionsExactlyRecovered: restartMaxAbsDifference === 0,
      maxAbsolutePredictionDifference: restartMaxAbsDifference,
      sqliteBytes
    },
    transfer: {
      heldOutMae: heldOut.mae,
      policy: transferPolicy,
      alwaysInteractAccuracy,
      alwaysWaitAccuracy,
      linearOnlyMae: linearHeldOutMae,
      shuffledOutcomeMae: shuffledHeldOutMae,
      countMatchedRandomFeatureMae: randomHeldOutMae
    },
    continuedLearning: {
      preFeedbackPrediction,
      actualOutcome: feedbackRow.y,
      predictionError: feedback.error,
      postFeedbackPrediction,
      updateCountAfterFeedback: restored.updates
    },
    resources: {
      elapsedMs: performance.now() - started,
      cpuUserMicros: cpuDelta.user,
      cpuSystemMicros: cpuDelta.system,
      heapDeltaBytes: memoryUsage().heapUsed - heapBefore,
      sqliteBytes,
      parameterCount: restored.parameterCount
    }
  };
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(runKeyLockEndToEnd(), null, 2));
}
