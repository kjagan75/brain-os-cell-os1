import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACTIONS, KeyLockEnvironment } from './key-lock.mjs';

const ACTION_DELTA = Object.freeze({ up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] });
const TRAIN_SEEDS = Array.from({ length: 40 }, (_, i) => 20501 + i);
const DEVELOPMENT_SEEDS = Array.from({ length: 40 }, (_, i) => 21501 + i);
const CONFIRMATION_SEEDS = Array.from({ length: 60 }, (_, i) => 22501 + i);
const PRIORS = [0, 0.1, 0.5, 1.5];
const MAX_STEPS = 180;
const FLOOR = 1e-12;

function rng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
function targetAt(observation, action) {
  const [dx, dy] = ACTION_DELTA[action];
  const x = observation.position.x + dx, y = observation.position.y + dy;
  if (x < 0 || y < 0 || x >= 7 || y >= 7) return '#';
  return observation.grid[y][x];
}
function contextFor(observation, action) {
  const targetTile = targetAt(observation, action);
  let beyondTile = '-';
  if (targetTile === '>') {
    const x = observation.position.x + ACTION_DELTA[action][0] + 1;
    const y = observation.position.y + ACTION_DELTA[action][1];
    beyondTile = x < 0 || y < 0 || x >= 7 || y >= 7 ? '#' : observation.grid[y][x];
  }
  const base = [targetTile, observation.hasKey ? 1 : 0, action].join('|');
  const augmented = [base, targetTile === '>' ? beyondTile : '-'].join('|');
  return { base, augmented, targetTile, beyondTile };
}
function chooseAction(observation, policy, random) {
  if (policy === 'random') return ACTIONS[Math.floor(random() * ACTIONS.length)];
  // Full-observation BFS oracle policy over (x, y, hasKey), including the
  // simulator's one-cell eastward conveyor push. This is a trajectory sampler,
  // not a model being trained or evaluated in the transition estimator.
  const queue = [{ x: observation.position.x, y: observation.position.y, hasKey: observation.hasKey, firstAction: null }];
  const visited = new Set([queue[0].x + '|' + queue[0].y + '|' + (queue[0].hasKey ? 1 : 0)]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const state = queue[cursor];
    for (const action of ACTIONS) {
      const [dx, dy] = ACTION_DELTA[action];
      const tx = state.x + dx, ty = state.y + dy;
      const tile = tx < 0 || ty < 0 || tx >= 7 || ty >= 7 ? '#' : observation.grid[ty][tx];
      if (tile === '#' || (tile === 'D' && !state.hasKey)) continue;
      let nx = tx, ny = ty, nextHasKey = state.hasKey || tile === 'K';
      if (tile === '>') {
        const pushX = nx + 1;
        const pushTile = pushX >= 7 ? '#' : observation.grid[ny][pushX];
        if (pushTile !== '#' && !(pushTile === 'D' && !nextHasKey)) {
          nx = pushX;
          if (pushTile === 'K') nextHasKey = true;
        }
      }
      const firstAction = state.firstAction ?? action;
      const landed = observation.grid[ny][nx];
      if (landed === 'G' && nextHasKey) return firstAction;
      const key = nx + '|' + ny + '|' + (nextHasKey ? 1 : 0);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ x: nx, y: ny, hasKey: nextHasKey, firstAction });
      }
    }
  }
  return ACTIONS[Math.floor(random() * ACTIONS.length)];
}
function collectEpisode({ seed, mechanism, policy }) {
  const env = new KeyLockEnvironment({ seed, mechanism });
  const random = rng(seed ^ (policy === 'random' ? 0x85ebca6b : 0xc2b2ae35) ^ (mechanism === 'conveyor' ? 0x27d4eb2f : 0));
  const records = [];
  while (!env.done && env.steps < MAX_STEPS) {
    const observation = env.observe();
    const action = chooseAction(observation, policy, random);
    const context = contextFor(observation, action);
    const result = env.step(action);
    records.push({
      seed, mechanism, policy, caseId: String(observation.step),
      base: context.base, augmented: context.augmented,
      outcome: [result.deltaX, result.deltaY, result.observation.hasKey ? 1 : 0].join('|')
    });
  }
  return { seed, mechanism, policy, success: env.done, steps: env.steps, records };
}
function trainCounts(records, contextField) {
  const counts = new Map();
  for (const row of records) {
    if (!counts.has(row[contextField])) counts.set(row[contextField], new Map());
    const outcomes = counts.get(row[contextField]);
    outcomes.set(row.outcome, (outcomes.get(row.outcome) ?? 0) + 1);
  }
  return counts;
}
function distribution(counts, context, alpha) {
  const observed = counts.get(context);
  if (!observed || observed.size === 0) {
    // No evidence is an abstention, never a probability-one prediction.
    return { probabilities: null, support: 0, abstain: true };
  }
  const keys = [...observed.keys(), '__OTHER__'];
  const total = [...observed.values()].reduce((a, b) => a + b, 0) + alpha * keys.length;
  const probabilities = Object.fromEntries(keys.map(key => [
    key, ((observed.get(key) ?? 0) + alpha) / total
  ]));
  return { probabilities, support: [...observed.values()].reduce((a, b) => a + b, 0), abstain: false };
}
function top(distribution) {
  return Object.entries(distribution).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
}
function brier(distribution, observed) {
  return Object.entries(distribution).reduce((sum, [key, p]) =>
    sum + (p - (key === observed ? 1 : 0)) ** 2, 0);
}
function calibrationSummary(rows, field) {
  if (!rows.length) return null;
  const abstained = rows.filter(row => row[field].support === 0 || row[field].abstain);
  const supported = rows.filter(row => row[field].support > 0 && !row[field].abstain && row[field].probabilities);
  if (!supported.length) return {
    count: rows.length, supportedCount: 0, abstainedCount: abstained.length,
    predictionCoverage: 0, accuracy: null, multiclassBrier: null, logLoss: null,
    topLabelECE: null, reliabilityBins: [], supportStrata: { '0': { count: rows.length, abstained: rows.length } }
  };
  let brierTotal = 0, logLossTotal = 0, correct = 0;
  const bins = Array.from({ length: 10 }, (_, i) => ({ lower: i / 10, upper: (i + 1) / 10, n: 0, confidence: 0, correct: 0 }));
  const supportGroups = new Map();
  for (const row of supported) {
    const pred = row[field], [winner, confidence] = top(pred.probabilities);
    if (winner === row.outcome) correct++;
    brierTotal += brier(pred.probabilities, row.outcome);
    logLossTotal += -Math.log(Math.max(FLOOR, pred.probabilities[row.outcome] ?? FLOOR));
    const bin = bins[Math.min(9, Math.floor(confidence * 10))];
    bin.n++; bin.confidence += confidence; bin.correct += winner === row.outcome ? 1 : 0;
    const bucket = pred.support === 1 ? '1' : pred.support <= 5 ? '2-5' : pred.support <= 20 ? '6-20' : '21+';
    if (!supportGroups.has(bucket)) supportGroups.set(bucket, { n: 0, correct: 0, brier: 0 });
    const group = supportGroups.get(bucket);
    group.n++; group.correct += winner === row.outcome ? 1 : 0; group.brier += brier(pred.probabilities, row.outcome);
  }
  let ece = 0, reliability = 0, resolution = 0;
  const prevalence = correct / supported.length;
  const reliabilityBins = bins.filter(bin => bin.n).map(bin => {
    const confidence = bin.confidence / bin.n, accuracy = bin.correct / bin.n;
    ece += bin.n / supported.length * Math.abs(confidence - accuracy);
    reliability += bin.n / supported.length * (confidence - accuracy) ** 2;
    resolution += bin.n / supported.length * (accuracy - prevalence) ** 2;
    return { lower: bin.lower, upper: bin.upper, count: bin.n, meanConfidence: confidence, accuracy };
  });
  const strata = Object.fromEntries([...supportGroups].map(([key, value]) => [key, {
    count: value.n, accuracy: value.correct / value.n, meanMulticlassBrier: value.brier / value.n
  }]));
  if (abstained.length) strata['0'] = { count: abstained.length, abstained: abstained.length };
  return {
    count: rows.length, supportedCount: supported.length, abstainedCount: abstained.length,
    predictionCoverage: supported.length / rows.length,
    accuracy: correct / supported.length,
    multiclassBrier: brierTotal / supported.length, logLoss: logLossTotal / supported.length,
    topLabelECE: ece,
    topLabelBrierDecomposition: { reliability, resolution, uncertainty: prevalence * (1 - prevalence), note: 'Binary top-label correctness decomposition; not the multiclass Brier decomposition.' },
    reliabilityBins, supportStrata: strata
  };
}
function clusterBootstrapDifference(rows, fieldA, fieldB, seed) {
  const eligible = rows.filter(row => row[fieldA]?.support > 0 && row[fieldB]?.support > 0 &&
    row[fieldA]?.probabilities && row[fieldB]?.probabilities);
  const clusters = new Map();
  for (const row of eligible) {
    const key = row.seed + '|' + row.mechanism + '|' + row.policy;
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push(row);
  }
  const values = [...clusters.values()].map(cluster => cluster.reduce((sum, row) =>
    sum + brier(row[fieldA].probabilities, row.outcome) - brier(row[fieldB].probabilities, row.outcome), 0) / cluster.length);
  if (values.length < 2) return { mean: null, lower95: null, upper95: null, clusters: values.length, excludedUnsupportedCases: rows.length - eligible.length };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const random = rng(seed);
  const samples = [];
  for (let i = 0; i < 1200; i++) {
    let total = 0;
    for (let j = 0; j < values.length; j++) total += values[Math.floor(random() * values.length)];
    samples.push(total / values.length);
  }
  samples.sort((a, b) => a - b);
  return { mean, lower95: samples[Math.floor(samples.length * 0.025)], upper95: samples[Math.floor(samples.length * 0.975)], clusters: values.length, excludedUnsupportedCases: rows.length - eligible.length, unit: 'paired bootstrap over seed/mechanism/policy clusters; negative favours fieldA' };
}
function outcomeDiversity(records, field) {
  const grouped = new Map();
  for (const row of records) {
    if (!grouped.has(row[field])) grouped.set(row[field], new Set());
    grouped.get(row[field]).add(row.outcome);
  }
  const ambiguous = [...grouped.values()].filter(set => set.size > 1).length;
  return { contexts: grouped.size, ambiguousContexts: ambiguous, ambiguousContextRate: grouped.size ? ambiguous / grouped.size : 0 };
}
function replayDeterminism() {
  const results = [];
  for (const mechanism of ['standard', 'conveyor']) {
    let matches = 0, comparisons = 0;
    for (let seed = 30101; seed < 30121; seed++) {
      const actions = Array.from({ length: 80 }, (_, i) => ACTIONS[(i * 7 + seed) % ACTIONS.length]);
      const run = () => {
        const env = new KeyLockEnvironment({ seed, mechanism });
        const trace = [];
        for (const action of actions) {
          if (env.done) break;
          const result = env.step(action);
          trace.push([result.deltaX, result.deltaY, result.observation.hasKey, result.done]);
        }
        return JSON.stringify(trace);
      };
      comparisons++;
      if (run() === run()) matches++;
    }
    results.push({ mechanism, identicalReplays: matches, replayComparisons: comparisons });
  }
  return results;
}
function assertDisjoint() {
  const partitions = [TRAIN_SEEDS, DEVELOPMENT_SEEDS, CONFIRMATION_SEEDS];
  for (let i = 0; i < partitions.length; i++) for (let j = i + 1; j < partitions.length; j++) {
    if (partitions[i].some(seed => partitions[j].includes(seed))) throw new Error('D seed partitions overlap');
  }
}
function buildRecords(seeds, policies) {
  const episodes = [];
  for (const mechanism of ['standard', 'conveyor']) for (const policy of policies) {
    for (const seed of seeds) episodes.push(collectEpisode({ seed, mechanism, policy }));
  }
  return episodes;
}
function score(records, countsByField, field, alpha) {
  return records.map(row => {
    const pred = distribution(countsByField[field], row[field], alpha);
    return { ...row, prediction: pred };
  });
}
function evaluateConfiguration(records, countsByField, field, alpha) {
  const scored = score(records, countsByField, field, alpha);
  const byGroup = {};
  for (const mechanism of ['standard', 'conveyor']) for (const policy of ['random', 'planner-selected']) {
    const key = mechanism + '/' + policy;
    byGroup[key] = calibrationSummary(scored.filter(row => row.mechanism === mechanism && row.policy === policy).map(row => ({
      ...row, selected: row.prediction
    })), 'selected');
  }
  return { field, alpha, overall: calibrationSummary(scored.map(row => ({ ...row, selected: row.prediction })), 'selected'), groups: byGroup, scored };
}
export function runM1536D({ outputPath = resolve('artifacts/m15-3-6d-root-cause-report.json') } = {}) {
  assertDisjoint();
  const trainingEpisodes = buildRecords(TRAIN_SEEDS, ['random', 'planner-selected']);
  const developmentEpisodes = buildRecords(DEVELOPMENT_SEEDS, ['random', 'planner-selected']);
  const confirmationEpisodes = buildRecords(CONFIRMATION_SEEDS, ['random', 'planner-selected']);
  const flatten = episodes => episodes.flatMap(episode => episode.records);
  const training = flatten(trainingEpisodes), development = flatten(developmentEpisodes), confirmation = flatten(confirmationEpisodes);
  const countsByField = { base: trainCounts(training, 'base'), augmented: trainCounts(training, 'augmented') };
  const candidates = [];
  for (const field of ['base', 'augmented']) for (const alpha of PRIORS) {
    const result = evaluateConfiguration(development, countsByField, field, alpha);
    candidates.push({ field, alpha, brier: result.overall.multiclassBrier, logLoss: result.overall.logLoss, ece: result.overall.topLabelECE, coverage: result.overall.predictionCoverage });
  }
  candidates.sort((a, b) => a.brier - b.brier || a.logLoss - b.logLoss || a.ece - b.ece || b.coverage - a.coverage);
  const selected = candidates[0];
  // Freeze the selected representation and prior before evaluating confirmation seeds.
  const finalEvaluation = evaluateConfiguration(confirmation, countsByField, selected.field, selected.alpha);
  const selectedScored = finalEvaluation.scored;
  const baselineCounts = trainCounts(training, 'base');
  const frequency = evaluateConfiguration(confirmation, { base: baselineCounts, augmented: countsByField.augmented }, selected.field, 0);
  const selectedFieldPredictions = selectedScored.map(row => ({ ...row, chosen: row.prediction }));
  const frequencyPredictions = frequency.scored.map(row => ({ ...row, chosen: row.prediction }));
  const pairedRows = selectedFieldPredictions.map((row, i) => ({
    ...row, selected: row.chosen, frequency: frequencyPredictions[i].chosen
  }));
  const confirmationComparison = clusterBootstrapDifference(pairedRows, 'selected', 'frequency', 910247);
  const report = {
    schema: 'm15-3-6d-root-cause-v1', milestone: 'M15.3.6D',
    scope: 'diagnostic model/context investigation only; no planner/runtime/persistence changes',
    design: {
      trainingSeeds: TRAIN_SEEDS, developmentSeeds: DEVELOPMENT_SEEDS, confirmationSeeds: CONFIRMATION_SEEDS,
      mechanisms: ['standard', 'conveyor'], policies: ['random', 'planner-selected'],
      trainingEpisodes: trainingEpisodes.length, developmentEpisodes: developmentEpisodes.length, confirmationEpisodes: confirmationEpisodes.length,
      finalTestSeeds19501to19600Accessed: false, estimatorUpdatedDuringEvaluation: false
    },
    determinism: replayDeterminism(),
    representation: {
      trainingBaseContextDiversity: Object.fromEntries(['standard', 'conveyor'].map(mechanism => [mechanism, outcomeDiversity(training.filter(row => row.mechanism === mechanism), 'base')])),
      trainingAugmentedContextDiversity: Object.fromEntries(['standard', 'conveyor'].map(mechanism => [mechanism, outcomeDiversity(training.filter(row => row.mechanism === mechanism), 'augmented')])),
      augmentedFeature: 'tile immediately beyond the conveyor push destination; ignored for non-conveyor target tiles'
    },
    estimatorComparison: { candidatePriors: PRIORS, candidates, selectedOnDevelopmentOnly: selected },
    distributionShift: {
      developmentMetrics: evaluateConfiguration(development, countsByField, selected.field, selected.alpha).overall,
      confirmationMetrics: finalEvaluation.overall,
      byMechanismAndPolicy: finalEvaluation.groups
    },
    confirmationAgainstRawFrequency: {
      selectedModel: { field: selected.field, alpha: selected.alpha },
      rawFrequencyOverall: frequency.overall,
      pairedSeedClusteredBrierDifference: confirmationComparison
    },
    confirmationSupportAndCalibration: finalEvaluation.overall,
    qualification: 'Confirmation partition was evaluated once after selecting representation/prior on the separate development partition. Results apply only to this simulator and these policies.',
    promotionAllowed: false,
    plannerIntegration: false
  };
  delete finalEvaluation.scored;
  delete frequency.scored;
  mkdirSync(resolve(outputPath, '..'), { recursive: true });
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && import.meta.url === new URL('file://' + resolve(process.argv[1])).href) {
  const outputPath = resolve(process.env.M1536D_OUTPUT ?? 'artifacts/m15-3-6d-root-cause-report.json');
  const report = runM1536D({ outputPath });
  console.log(JSON.stringify({
    outputPath, trainingEpisodes: report.design.trainingEpisodes,
    developmentEpisodes: report.design.developmentEpisodes,
    confirmationEpisodes: report.design.confirmationEpisodes,
    selected: report.estimatorComparison.selectedOnDevelopmentOnly,
    confirmation: report.confirmationSupportAndCalibration,
    finalTestSeeds19501to19600Accessed: report.design.finalTestSeeds19501to19600Accessed,
    promotionAllowed: report.promotionAllowed
  }, null, 2));
}
