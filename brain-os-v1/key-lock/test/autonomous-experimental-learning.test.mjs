import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { SemanticIntelligence } from '../src/semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from '../src/closed-loop-goal-learning.mjs';
import { AutonomousExperimentalLearning } from '../src/autonomous-experimental-learning.mjs';
import { CrossTaskKnowledge } from '../src/cross-task-knowledge.mjs';
import { ReliableAutonomy } from '../src/reliable-autonomy.mjs';
import { GeneralIntelligenceRuntime } from '../src/general-intelligence-runtime.mjs';

const proposal = { feature: 'delivery.complete', candidate: 'prefer true', confidence: 0.9,
  evidence: { success: 12, comparison: 12 }, status: 'proposed-not-verified' };
function setup(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m12-'));
  const path = join(dir, 'brain.sqlite');
  let kernel;
  try {
    kernel = new GeneralCognitiveKernel(path);
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const registered = m11.registerProposal('delivery', proposal);
    const m12 = new AutonomousExperimentalLearning(kernel, m11);
    run({ dir, path, kernel, m10, m11, m12, proposalId: registered.proposalId });
  } finally {
    kernel?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
function adapter({ failAt = Infinity, malformed = false } = {}) {
  let calls = 0;
  return {
    taskId: 'delivery', executionMode: 'guarded',
    compileCandidate: hypothesis => ({ kind: 'candidate', hypothesis }),
    baselinePolicy: () => ({ kind: 'baseline' }),
    runEpisode({ seed, policy, episodeId, split, maxActions }) {
      calls++;
      if (calls === failAt) throw new Error('injected interruption');
      const candidate = policy.kind === 'candidate';
      const success = candidate ? seed % 8 !== 3 : seed % 8 < 3;
      return {
        report: { executionMode: 'guarded', status: success ? 'completed' : 'paused', goalVerified: success },
        evaluation: malformed && calls === 1 ? { safetyPassed: true } : {
          safetyPassed: true, delayedGoalVerified: success, reward: success ? (candidate ? 0.9 : 0.7) : 0.1
        }
      };
    },
    get calls() { return calls; }
  };
}
const cases = (start, count, stratum = 'ordinary') =>
  Array.from({ length: count }, (_, i) => ({ seed: start + i, stratum }));

test('M12.1 executes candidate and baseline on paired seeds and sends only held-out validation to M11', () => {
  setup(({ m11, m12, proposalId }) => {
    const env = adapter();
    const result = m12.run({ experimentId: 'm12-main', taskId: 'delivery', proposalId,
      adapter: env, trainingCases: cases(1, 4), validationCases: cases(100, 8) });
    assert.equal(result.status, 'completed');
    assert.equal(env.calls, 24);
    assert.deepEqual(result.armRuns.map(row => ({ ...row })), [
      { split: 'train', arm: 'baseline', runs: 4 },
      { split: 'train', arm: 'candidate', runs: 4 },
      { split: 'validation', arm: 'baseline', runs: 8 },
      { split: 'validation', arm: 'candidate', runs: 8 }
    ]);
    assert.equal(result.evaluation.metrics.validationPairs, 8);
    assert.equal(result.evaluation.metrics.candidateSuccesses, 7);
    assert.equal(result.evaluation.metrics.baselineSuccesses, 3);
    assert.equal(result.evaluation.status, 'eligible-for-human-review');
    assert.equal(m11.evaluate('delivery', proposalId).eligibleForReview, true);
  });
});

test('M12.2 rejects overlapping seeds, duplicate cases and malformed adapters before execution', () => {
  setup(({ m12, proposalId }) => {
    const env = adapter();
    const base = { experimentId: 'invalid', taskId: 'delivery', proposalId, adapter: env,
      trainingCases: cases(1, 2), validationCases: cases(3, 2) };
    assert.throws(() => m12.run({ ...base, validationCases: cases(2, 2) }), /disjoint/);
    assert.throws(() => m12.run({ ...base, trainingCases: [{ seed: 1 }, { seed: 1 }] }), /duplicate/);
    assert.throws(() => m12.run({ ...base, adapter: { taskId: 'delivery' } }), /compileCandidate/);
    assert.equal(env.calls, 0);
  });
});

test('M12.3 resumes an interrupted experiment without rerunning completed arms', () => {
  setup(({ m12, proposalId }) => {
    const config = { experimentId: 'resume-me', taskId: 'delivery', proposalId,
      trainingCases: cases(1, 1), validationCases: cases(100, 8) };
    const broken = adapter({ failAt: 3 });
    assert.throws(() => m12.run({ ...config, adapter: broken }), /injected interruption/);
    assert.equal(m12.summary('resume-me').status, 'interrupted');
    const before = broken.calls;
    const resumed = adapter();
    const result = m12.run({ ...config, adapter: resumed });
    assert.equal(result.status, 'completed');
    assert.equal(resumed.calls, 16);
    assert.equal(before, 3);
    assert.equal(result.evaluation.metrics.validationPairs, 8);
  });
});

test('M12.4 is idempotent after restart and binds experiment identity to its configuration', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m12-restart-'));
  const path = join(dir, 'brain.sqlite');
  let kernel;
  try {
    kernel = new GeneralCognitiveKernel(path);
    let m10 = new SemanticIntelligence(kernel);
    let m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    let m12 = new AutonomousExperimentalLearning(kernel, m11);
    const config = { experimentId: 'persisted', taskId: 'delivery', proposalId,
      trainingCases: cases(1, 2), validationCases: cases(100, 8) };
    const firstAdapter = adapter();
    m12.run({ ...config, adapter: firstAdapter });
    kernel.close();
    kernel = new GeneralCognitiveKernel(path);
    m10 = new SemanticIntelligence(kernel);
    m11 = new ClosedLoopGoalLearning(kernel, m10);
    m12 = new AutonomousExperimentalLearning(kernel, m11);
    const secondAdapter = adapter();
    const result = m12.run({ ...config, adapter: secondAdapter });
    assert.equal(result.status, 'completed');
    assert.equal(secondAdapter.calls, 0);
    assert.throws(() => m12.run({ ...config, candidatePolicyId: 'different', adapter: adapter() }),
      /different experiment specification/);
  } finally {
    kernel?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M12.5 rejects missing evaluator labels and never records fabricated outcomes', () => {
  setup(({ m12, proposalId, m11 }) => {
    assert.throws(() => m12.run({ experimentId: 'bad-label', taskId: 'delivery', proposalId,
      adapter: adapter({ malformed: true }), trainingCases: cases(1, 1), validationCases: cases(100, 2) }),
      /evaluator safety and delayed-goal labels/);
    assert.equal(m11.evaluate('delivery', proposalId).metrics.validationPairs, 0);
  });
});

test('M12.6 refuses to experiment on a candidate already closed by human review', () => {
  setup(({ m12, m11, proposalId }) => {
    for (let i = 0; i < 8; i++) {
      const success = i !== 7;
      const baseline = i < 3;
      m11.recordPairedTrial({ taskId: 'delivery', proposalId, pairId: 'pre-' + i,
        candidateEpisodeId: 'pre-c-' + i, baselineEpisodeId: 'pre-b-' + i,
        candidateReport: { status: success ? 'completed' : 'paused', goalVerified: success },
        baselineReport: { status: baseline ? 'completed' : 'paused', goalVerified: baseline },
        candidateEvaluation: { safetyPassed: true, delayedGoalVerified: success, reward: success ? 0.9 : 0.1 },
        baselineEvaluation: { safetyPassed: true, delayedGoalVerified: baseline, reward: baseline ? 0.7 : 0.2 } });
    }
    m11.review('delivery', proposalId, { decision: 'reject', reviewer: 'owner', reason: 'Rejected after review.' });
    assert.throws(() => m12.run({ experimentId: 'closed', taskId: 'delivery', proposalId,
      adapter: adapter(), trainingCases: cases(1, 1), validationCases: cases(100, 8) }),
      /after human review has closed it/);
  });
});

test('M12.7 integrated M8 runtime exposes the M12 experiment runner on the shared store', () => {
  setup(({ kernel, m11, m12, proposalId }) => {
    const knowledge = new CrossTaskKnowledge(kernel);
    const reliableAutonomy = new ReliableAutonomy(kernel, knowledge);
    const engine = { reliableAutonomy, runReliableGoal() {
      return { status: 'completed', actions: 0, mismatches: 0, abstentions: 0,
        safetyRejections: 0, stopReason: null, concepts: {}, decisions: [] };
    }};
    const runtime = new GeneralIntelligenceRuntime({ kernel, knowledge, reliableAutonomy,
      engine, closedLoopLearning: m11, experimentalLearning: m12 });
    const result = runtime.runExperiments({ experimentId: 'runtime-m12', taskId: 'delivery',
      proposalId, adapter: adapter(), trainingCases: cases(1, 2), validationCases: cases(100, 8) });
    assert.equal(result.status, 'completed');
    assert.equal(result.evaluation.metrics.validationPairs, 8);
    assert.throws(() => new GeneralIntelligenceRuntime({ kernel, knowledge, reliableAutonomy,
      engine, closedLoopLearning: m11, experimentalLearning: { db: kernel.db, m11: {} } }),
      /runtime M11 closed-loop learning instance/);
  });
});
