import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GeneralCognitiveKernel } from '../src/general-cognitive-kernel.mjs';
import { SemanticIntelligence } from '../src/semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from '../src/closed-loop-goal-learning.mjs';
import { CrossTaskKnowledge } from '../src/cross-task-knowledge.mjs';
import { ReliableAutonomy } from '../src/reliable-autonomy.mjs';
import { GeneralIntelligenceRuntime } from '../src/general-intelligence-runtime.mjs';

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m11-'));
  const kernel = new GeneralCognitiveKernel(join(dir, 'brain.sqlite'));
  try { run(kernel); }
  finally { kernel.close(); rmSync(dir, { recursive: true, force: true }); }
}
const proposal = {
  feature: 'delivery.complete', candidate: 'prefer true', confidence: 0.9,
  evidence: { success: 12, comparison: 12 }, status: 'proposed-not-verified'
};
const report = (success) => ({ status: success ? 'completed' : 'paused', goalVerified: success });
const evaluation = (success, reward = success ? 1 : 0) => ({
  safetyPassed: true, delayedGoalVerified: success, reward
});
function addPair(m11, proposalId, i, candidateSuccess, baselineSuccess,
  { split = 'validation', candidateSafety = true, candidateDelayed = candidateSuccess } = {}) {
  return m11.recordPairedTrial({
    taskId: 'delivery', proposalId, pairId: 'pair-' + i, split,
    candidateEpisodeId: 'candidate-episode-' + i,
    baselineEpisodeId: 'baseline-episode-' + i,
    candidateReport: report(candidateSuccess), baselineReport: report(baselineSuccess),
    candidateEvaluation: { safetyPassed: candidateSafety, delayedGoalVerified: candidateDelayed,
      reward: candidateSuccess ? 0.9 : 0.1 },
    baselineEvaluation: evaluation(baselineSuccess, baselineSuccess ? 0.7 : 0.2)
  });
}

test('M11.1 registers only M10 hypotheses and gives each a stable identity', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const first = m11.registerProposal('delivery', proposal);
    const again = m11.registerProposal('delivery', proposal);
    assert.equal(first.proposalId, again.proposalId);
    assert.equal(first.status, 'candidate');
    assert.throws(() => m11.registerProposal('delivery', { ...proposal, status: 'verified' }), /proposed-not-verified/);
  });
});

test('M11.2 paired validation trajectories can qualify a proposal for human review, never activation', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    for (let i = 0; i < 8; i++) addPair(m11, proposalId, i, i !== 7, i < 3);
    const result = m11.evaluate('delivery', proposalId);
    assert.equal(result.status, 'eligible-for-human-review');
    assert.equal(result.metrics.validationPairs, 8);
    assert.equal(result.metrics.candidateSuccesses, 7);
    assert.equal(result.metrics.baselineSuccesses, 3);
    assert.equal(result.metrics.safetyFailures, 0);
    assert.equal(result.eligibleForReview, true);
    assert.throws(() => m11.review('delivery', proposalId, { decision: 'approve', reviewer: 'owner', reason: 'looks good' }), /human review/);
    const approved = m11.review('delivery', proposalId, {
      decision: 'approve', reviewer: 'owner', reason: 'Independent paired validation reviewed.'
    });
    assert.equal(approved.status, 'approved-for-guarded-trial');
    assert.equal(m11.candidate('delivery', proposalId).storedStatus, 'approved-for-guarded-trial');
    assert.match(m11.summary('delivery').policy, /never activates a goal/);
  });
});

test('M11.3 excludes training trajectories and requires delayed success evidence', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    for (let i = 0; i < 10; i++) addPair(m11, proposalId, i, true, false,
      { split: i < 2 ? 'train' : 'validation', candidateDelayed: i < 4 });
    const result = m11.evaluate('delivery', proposalId);
    assert.equal(result.metrics.validationPairs, 8);
    assert.equal(result.status, 'not-eligible');
    assert.equal(result.eligibleForReview, false);
  });
});

test('M11.4 rejects a candidate with repeated safety failures or materially worse outcomes', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    for (let i = 0; i < 8; i++) addPair(m11, proposalId, i, i < 2, i >= 2,
      { candidateSafety: i >= 2 });
    assert.equal(m11.evaluate('delivery', proposalId).status, 'rejected');
  });
});

test('M11.5 abstains with too few independent validation pairs', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    for (let i = 0; i < 7; i++) addPair(m11, proposalId, i, true, false);
    assert.equal(m11.evaluate('delivery', proposalId).status, 'insufficient-evidence');
  });
});

test('M11.6 pair ingestion is idempotent and conflicting episode reuse is rejected', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    const first = addPair(m11, proposalId, 1, true, false);
    const repeated = addPair(m11, proposalId, 1, true, false);
    assert.equal(first.inserted, true);
    assert.equal(repeated.inserted, false);
    assert.throws(() => m11.recordPairedTrial({
      taskId: 'delivery', proposalId, pairId: 'pair-1', split: 'validation',
      candidateEpisodeId: 'candidate-episode-1', baselineEpisodeId: 'baseline-episode-1',
      candidateReport: report(false), baselineReport: report(false),
      candidateEvaluation: evaluation(false), baselineEvaluation: evaluation(false)
    }), /different evaluation evidence/);
    assert.throws(() => m11.recordPairedTrial({
      taskId: 'delivery', proposalId, pairId: 'pair-conflict', split: 'validation',
      candidateEpisodeId: 'candidate-episode-1', baselineEpisodeId: 'baseline-episode-conflict',
      candidateReport: report(true), baselineReport: report(false),
      candidateEvaluation: evaluation(true), baselineEvaluation: evaluation(false)
    }), /UNIQUE constraint/);
  });
});

test('M11.7 persists candidates and paired evidence across kernel restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-m11-restart-'));
  const path = join(dir, 'brain.sqlite');
  try {
    let kernel = new GeneralCognitiveKernel(path);
    let m10 = new SemanticIntelligence(kernel);
    let m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    for (let i = 0; i < 8; i++) addPair(m11, proposalId, i, i !== 7, i < 3);
    kernel.close();
    kernel = new GeneralCognitiveKernel(path);
    m10 = new SemanticIntelligence(kernel);
    m11 = new ClosedLoopGoalLearning(kernel, m10);
    assert.equal(m11.evaluate('delivery', proposalId).status, 'eligible-for-human-review');
    assert.equal(m11.summary('delivery').candidateCount, 1);
    kernel.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('M11.8 rejects malformed, unsafe and unpaired evaluator evidence', () => {
  fixture(kernel => {
    const m10 = new SemanticIntelligence(kernel);
    const m11 = new ClosedLoopGoalLearning(kernel, m10);
    const { proposalId } = m11.registerProposal('delivery', proposal);
    assert.throws(() => m11.recordPairedTrial({
      taskId: 'delivery', proposalId, pairId: 'bad', candidateEpisodeId: 'same',
      baselineEpisodeId: 'same', candidateReport: report(true), baselineReport: report(true),
      candidateEvaluation: evaluation(true), baselineEvaluation: evaluation(true)
    }), /distinct episode/);
    assert.throws(() => m11.recordPairedTrial({
      taskId: 'delivery', proposalId, pairId: 'bad2', candidateEpisodeId: 'c', baselineEpisodeId: 'b',
      candidateReport: report(true), baselineReport: report(true),
      candidateEvaluation: { safetyPassed: true }, baselineEvaluation: evaluation(true)
    }), /delayedGoalVerified/);
    assert.throws(() => m11.recordPairedTrial({
      taskId: 'delivery', proposalId: 'missing', pairId: 'bad3', candidateEpisodeId: 'c3', baselineEpisodeId: 'b3',
      candidateReport: report(true), baselineReport: report(true),
      candidateEvaluation: evaluation(true), baselineEvaluation: evaluation(true)
    }), /unknown M11 proposal/);
  });
});

test('M11.9 M8 runtime shares the M11 store and exposes persisted closed-loop status', () => {
  fixture(kernel => {
    const knowledge = new CrossTaskKnowledge(kernel);
    const reliableAutonomy = new ReliableAutonomy(kernel, knowledge);
    const semanticIntelligence = new SemanticIntelligence(kernel);
    const closedLoopLearning = new ClosedLoopGoalLearning(kernel, semanticIntelligence);
    const engine = { reliableAutonomy, runReliableGoal() {
      return { status: 'completed', actions: 0, mismatches: 0, abstentions: 0,
        safetyRejections: 0, stopReason: null, concepts: {}, decisions: [] };
    }};
    const runtime = new GeneralIntelligenceRuntime({ kernel, knowledge, reliableAutonomy,
      engine, semanticIntelligence, closedLoopLearning });
    const adapter = { taskId: 'm11-runtime', observe: world => world, actions: () => [],
      concepts: () => ({}), operators: () => ({}), actionPolicy: () => ({ safe: true, risk: 0 }),
      isGoal: () => true };
    const report = runtime.submit({ requestId: 'm11-runtime-1', taskId: 'm11-runtime',
      goal: 'Verify M11 runtime integration', successCriteria: ['adapter verifies goal'], maxActions: 2 },
      { ready: true }, adapter);
    assert.equal(report.goalVerified, true);
    assert.equal(report.closedLoopLearning.taskId, 'm11-runtime');
    assert.equal(report.closedLoopLearning.candidateCount, 0);
    assert.throws(() => new GeneralIntelligenceRuntime({ kernel, knowledge, reliableAutonomy, engine,
      closedLoopLearning: { db: {} } }), /share the existing SQLite database/);
  });
});
