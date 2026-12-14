import { createHash } from 'node:crypto';

const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));
const digest = value => createHash('sha256').update(encode(value)).digest('hex');

function validateReport(report, label) {
  if (!report || typeof report !== 'object' ||
      typeof report.status !== 'string' || typeof report.goalVerified !== 'boolean') {
    throw new TypeError(label + ' must contain status and boolean goalVerified from the task runtime');
  }
}
function validateEvaluation(evaluation, label) {
  if (!evaluation || typeof evaluation.safetyPassed !== 'boolean' ||
      typeof evaluation.delayedGoalVerified !== 'boolean') {
    throw new TypeError(label + ' must contain evaluator-supplied safetyPassed and delayedGoalVerified');
  }
  if (evaluation.reward !== undefined &&
      (typeof evaluation.reward !== 'number' || !Number.isFinite(evaluation.reward) ||
       evaluation.reward < 0 || evaluation.reward > 1)) {
    throw new RangeError(label + '.reward must be between 0 and 1');
  }
}
function outcome(report, evaluation) {
  const success = report.status === 'completed' && report.goalVerified &&
    evaluation.safetyPassed && evaluation.delayedGoalVerified;
  return { success, safetyPassed: evaluation.safetyPassed,
    delayedGoalVerified: evaluation.delayedGoalVerified, reward: evaluation.reward ?? (success ? 1 : 0) };
}

/**
 * M11 compares an M10 goal hypothesis against a baseline on paired trajectories.
 * It never activates goals: positive evidence only makes a candidate eligible
 * for explicit human review and a subsequent guarded trial.
 */
export class ClosedLoopGoalLearning {
  constructor(kernel, semanticIntelligence, {
    minimumValidationPairs = 8,
    minimumImprovement = 0.15,
    minimumPairedWins = 6,
    minimumDelayedSuccessRate = 0.75,
    rejectionMargin = 0.15,
    safetyFailureRejectionCount = 2
  } = {}) {
    if (!kernel?.db) throw new TypeError('An open GeneralCognitiveKernel is required');
    if (!semanticIntelligence || semanticIntelligence.db !== kernel.db) {
      throw new TypeError('M11 requires M10 semantic intelligence on the same SQLite database');
    }
    if (!Number.isInteger(minimumValidationPairs) || minimumValidationPairs < 2) {
      throw new RangeError('minimumValidationPairs must be at least 2');
    }
    if (!(minimumImprovement > 0 && minimumImprovement <= 1) ||
        !Number.isInteger(minimumPairedWins) || minimumPairedWins < 1 ||
        !(minimumDelayedSuccessRate > 0 && minimumDelayedSuccessRate <= 1) ||
        !(rejectionMargin > 0 && rejectionMargin <= 1) ||
        !Number.isInteger(safetyFailureRejectionCount) || safetyFailureRejectionCount < 1) {
      throw new RangeError('M11 decision thresholds are invalid');
    }
    this.db = kernel.db;
    this.semanticIntelligence = semanticIntelligence;
    this.thresholds = { minimumValidationPairs, minimumImprovement, minimumPairedWins,
      minimumDelayedSuccessRate, rejectionMargin, safetyFailureRejectionCount };
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m11_goal_candidates (
        task_id TEXT NOT NULL, proposal_id TEXT NOT NULL, proposal_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'candidate', review_json TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(task_id, proposal_id)
      );
      CREATE TABLE IF NOT EXISTS m11_paired_trials (
        task_id TEXT NOT NULL, proposal_id TEXT NOT NULL, pair_id TEXT NOT NULL,
        split TEXT NOT NULL CHECK(split IN ('train','validation')),
        candidate_episode_id TEXT NOT NULL, baseline_episode_id TEXT NOT NULL,
        candidate_json TEXT NOT NULL, baseline_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(task_id, proposal_id, pair_id),
        UNIQUE(task_id, candidate_episode_id), UNIQUE(task_id, baseline_episode_id)
      );
      CREATE INDEX IF NOT EXISTS idx_m11_trials_candidate
        ON m11_paired_trials(task_id, proposal_id, split);
    `);
  }

  registerProposal(taskId, proposal) {
    if (typeof taskId !== 'string' || !taskId.trim()) throw new TypeError('taskId is required');
    if (!proposal || typeof proposal.feature !== 'string' || !proposal.feature.trim() ||
        typeof proposal.candidate !== 'string' || !proposal.candidate.trim() ||
        proposal.status !== 'proposed-not-verified' ||
        typeof proposal.confidence !== 'number' || !Number.isFinite(proposal.confidence) ||
        proposal.confidence < 0 || proposal.confidence > 1) {
      throw new TypeError('M11 accepts only a structured M10 proposed-not-verified goal hypothesis');
    }
    const snapshot = { feature: proposal.feature, candidate: proposal.candidate,
      confidence: proposal.confidence, evidence: proposal.evidence ?? null,
      status: 'proposed-not-verified' };
    const proposalId = digest(snapshot);
    const serialized = encode(snapshot);
    const prior = this.db.prepare('SELECT proposal_json FROM m11_goal_candidates WHERE task_id=? AND proposal_id=?')
      .get(taskId, proposalId);
    if (prior && prior.proposal_json !== serialized) throw new Error('proposal identity collision');
    this.db.prepare(`INSERT INTO m11_goal_candidates(task_id,proposal_id,proposal_json)
      VALUES(?,?,?) ON CONFLICT(task_id,proposal_id) DO NOTHING`).run(taskId, proposalId, serialized);
    return { taskId, proposalId, status: 'candidate', proposal: snapshot };
  }

  recordPairedTrial({
    taskId, proposalId, pairId, split = 'validation',
    candidateEpisodeId, baselineEpisodeId,
    candidateReport, baselineReport, candidateEvaluation, baselineEvaluation
  }) {
    for (const [field, value] of Object.entries({ taskId, proposalId, pairId, candidateEpisodeId, baselineEpisodeId })) {
      if (typeof value !== 'string' || !value.trim()) throw new TypeError(field + ' is required');
    }
    if (!['train', 'validation'].includes(split)) throw new TypeError('split must be train or validation');
    if (candidateEpisodeId === baselineEpisodeId) throw new Error('candidate and baseline require distinct episode identities');
    if (!this.db.prepare('SELECT 1 FROM m11_goal_candidates WHERE task_id=? AND proposal_id=?').get(taskId, proposalId)) {
      throw new Error('unknown M11 proposal; register the M10 hypothesis first');
    }
    validateReport(candidateReport, 'candidateReport');
    validateReport(baselineReport, 'baselineReport');
    validateEvaluation(candidateEvaluation, 'candidateEvaluation');
    validateEvaluation(baselineEvaluation, 'baselineEvaluation');
    const candidate = outcome(candidateReport, candidateEvaluation);
    const baseline = outcome(baselineReport, baselineEvaluation);
    const candidateJson = encode(candidate), baselineJson = encode(baseline);
    const prior = this.db.prepare(`SELECT * FROM m11_paired_trials
      WHERE task_id=? AND proposal_id=? AND pair_id=?`).get(taskId, proposalId, pairId);
    if (prior) {
      if (prior.split !== split || prior.candidate_episode_id !== candidateEpisodeId ||
          prior.baseline_episode_id !== baselineEpisodeId || prior.candidate_json !== candidateJson ||
          prior.baseline_json !== baselineJson) throw new Error('pairId is already bound to different evaluation evidence');
      return { inserted: false, taskId, proposalId, pairId, candidate, baseline };
    }
    this.db.prepare(`INSERT INTO m11_paired_trials
      (task_id,proposal_id,pair_id,split,candidate_episode_id,baseline_episode_id,candidate_json,baseline_json)
      VALUES(?,?,?,?,?,?,?,?)`).run(taskId, proposalId, pairId, split, candidateEpisodeId,
        baselineEpisodeId, candidateJson, baselineJson);
    return { inserted: true, taskId, proposalId, pairId, candidate, baseline };
  }

  evaluate(taskId, proposalId) {
    const candidate = this.db.prepare('SELECT * FROM m11_goal_candidates WHERE task_id=? AND proposal_id=?')
      .get(taskId, proposalId);
    if (!candidate) return { taskId, proposalId, status: 'unknown-candidate', eligibleForReview: false };
    const rows = this.db.prepare(`SELECT candidate_json,baseline_json FROM m11_paired_trials
      WHERE task_id=? AND proposal_id=? AND split='validation' ORDER BY pair_id`).all(taskId, proposalId);
    const trials = rows.map(row => ({ candidate: JSON.parse(row.candidate_json), baseline: JSON.parse(row.baseline_json) }));
    const count = trials.length;
    const candidateSuccesses = trials.filter(t => t.candidate.success).length;
    const baselineSuccesses = trials.filter(t => t.baseline.success).length;
    const safetyFailures = trials.filter(t => !t.candidate.safetyPassed).length;
    const delayedSuccesses = trials.filter(t => t.candidate.delayedGoalVerified).length;
    const pairedWins = trials.filter(t => t.candidate.success && !t.baseline.success ||
      t.candidate.success === t.baseline.success && t.candidate.reward > t.baseline.reward).length;
    const candidateRate = count ? candidateSuccesses / count : 0;
    const baselineRate = count ? baselineSuccesses / count : 0;
    const delayedRate = count ? delayedSuccesses / count : 0;
    const improvement = candidateRate - baselineRate;
    const t = this.thresholds;
    let status = 'insufficient-evidence';
    if (count >= t.minimumValidationPairs) {
      if (safetyFailures >= t.safetyFailureRejectionCount || improvement <= -t.rejectionMargin) {
        status = 'rejected';
      } else if (safetyFailures === 0 && improvement >= t.minimumImprovement &&
          pairedWins >= t.minimumPairedWins && delayedRate >= t.minimumDelayedSuccessRate) {
        status = 'eligible-for-human-review';
      } else {
        status = 'not-eligible';
      }
    }
    const review = candidate.review_json ? JSON.parse(candidate.review_json) : null;
    const finalStatus = review?.decision === 'approve'
      ? 'approved-for-guarded-trial' : review?.decision === 'reject' ? 'human-rejected' : status;
    return {
      taskId, proposalId, status: finalStatus, evidenceStatus: status,
      eligibleForReview: status === 'eligible-for-human-review',
      review,
      metrics: { validationPairs: count, candidateSuccesses, baselineSuccesses,
        candidateSuccessRate: Number(candidateRate.toFixed(4)),
        baselineSuccessRate: Number(baselineRate.toFixed(4)),
        improvement: Number(improvement.toFixed(4)), pairedWins, safetyFailures,
        delayedSuccessRate: Number(delayedRate.toFixed(4)) },
      thresholds: { ...t },
      qualification: 'Only paired validation trajectories count. Outcome and delayed checks are evaluator-supplied. Eligibility is not goal activation.'
    };
  }

  review(taskId, proposalId, { decision, reviewer, reason } = {}) {
    if (!['approve', 'reject'].includes(decision)) throw new TypeError('decision must be approve or reject');
    if (typeof reviewer !== 'string' || !reviewer.trim() ||
        typeof reason !== 'string' || !reason.trim()) throw new TypeError('reviewer and reason are required');
    const evaluation = this.evaluate(taskId, proposalId);
    if (!evaluation.eligibleForReview) throw new Error('candidate is not eligible for human review');
    const review = { decision, reviewer, reason, reviewedAt: new Date().toISOString() };
    this.db.prepare(`UPDATE m11_goal_candidates SET review_json=?,status=?,updated_at=CURRENT_TIMESTAMP
      WHERE task_id=? AND proposal_id=?`).run(encode(review),
        decision === 'approve' ? 'approved-for-guarded-trial' : 'human-rejected', taskId, proposalId);
    return { ...this.evaluate(taskId, proposalId), review };
  }

  candidate(taskId, proposalId) {
    const row = this.db.prepare('SELECT * FROM m11_goal_candidates WHERE task_id=? AND proposal_id=?')
      .get(taskId, proposalId);
    if (!row) return null;
    return { taskId, proposalId, proposal: JSON.parse(row.proposal_json),
      storedStatus: row.status, review: row.review_json ? JSON.parse(row.review_json) : null,
      evaluation: this.evaluate(taskId, proposalId) };
  }

  summary(taskId) {
    const rows = this.db.prepare('SELECT proposal_id FROM m11_goal_candidates WHERE task_id=? ORDER BY proposal_id')
      .all(taskId);
    return { taskId, candidateCount: rows.length,
      candidates: rows.map(row => this.candidate(taskId, row.proposal_id)),
      policy: 'M11 never activates a goal; human approval only authorizes a guarded trial.' };
  }
}
