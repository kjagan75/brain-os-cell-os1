import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { SemanticIntelligence } from '../src/semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from '../src/closed-loop-goal-learning.mjs';
import { AutonomousExperimentalLearning } from '../src/autonomous-experimental-learning.mjs';
import { KeyLockAgent } from '../src/key-lock.mjs';
import { makeM13Cases, runM13RealEnvironmentExperiment } from '../src/m13-real-environment-learning.mjs';

function withStack(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m13-'));
  const databasePath = join(dir, 'brain.sqlite');
  let kernel;
  try {
    kernel = new GeneralCognitiveKernel(databasePath);
    const semanticIntelligence = new SemanticIntelligence(kernel);
    const closedLoopLearning = new ClosedLoopGoalLearning(kernel, semanticIntelligence);
    const experimentalLearning = new AutonomousExperimentalLearning(kernel, closedLoopLearning, {
      maxPairs: 40, maxActions: 180
    });
    run({ dir, databasePath, kernel, semanticIntelligence, closedLoopLearning, experimentalLearning });
  } finally {
    kernel?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test('M13 connects M12 to real KeyLockEnvironment with disjoint frozen partial-observation validation', () => {
  withStack(({ databasePath, kernel, semanticIntelligence, closedLoopLearning, experimentalLearning }) => {
    const trainingCases = makeM13Cases(8301, 8);
    const validationCases = makeM13Cases(9301, 8);
    const report = runM13RealEnvironmentExperiment({
      databasePath, kernel, semanticIntelligence, closedLoopLearning, experimentalLearning,
      trainingCases, validationCases, pretrainingEpisodes: 4, adaptationEpisodes: 4,
      actionBudget: 180
    });
    assert.equal(report.partitions.disjoint, true);
    assert.equal(report.partitions.trainingSeeds.length, 8);
    assert.equal(report.partitions.validationSeeds.length, 8);
    assert.equal(report.mechanismAdaptation.directProbeActions, 12);
    assert.equal(report.mechanismAdaptation.learnedConveyorPrediction.supported, true);
    assert.equal(report.mechanismAdaptation.learnedConveyorPrediction.deltaX, 2);
    assert.equal(report.validationModelFrozen, true);
    assert.equal(report.metrics.train.candidate.episodes, 8);
    assert.equal(report.metrics.train.baseline.episodes, 8);
    assert.equal(report.metrics.validation.candidate.episodes, 8);
    assert.equal(report.metrics.validation.baseline.episodes, 8);
    assert.equal(report.metrics.validation.candidate.safetyFailures, 0);
    assert.equal(report.metrics.validation.baseline.safetyFailures, 0);
    assert.equal(report.m10Proposal.feature, 'goalReached');
    assert.equal(report.m10Proposal.candidate, 'prefer true');
    assert.equal(report.experiment.status, 'completed');
    assert.equal(report.experiment.evaluation.metrics.validationPairs, 8);

    const restored = new KeyLockAgent(databasePath);
    const prediction = restored.model.predict({ targetTile: '>', hasKey: false, action: 'right' });
    assert.equal(prediction?.supported, true);
    assert.equal(prediction?.deltaX, 2);
    assert.ok(restored.store.experienceCount > 0);
    restored.close();
  });
});

test('M13 partitions use distinct seed identities and preserve environment strata', () => {
  const train = makeM13Cases(100, 8);
  const validation = makeM13Cases(200, 8);
  assert.equal(new Set(train.map(item => item.seed)).size, 8);
  assert.equal(new Set(validation.map(item => item.seed)).size, 8);
  assert.equal(train.some(item => validation.some(other => other.seed === item.seed)), false);
  assert.ok(train.every(item => /^door-band-[123]$/.test(item.stratum)));
});
