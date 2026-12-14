import { createHash } from 'node:crypto';

const stable = value => value && typeof value === 'object'
  ? Array.isArray(value) ? value.map(stable)
    : Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]))
  : value;
const encode = value => JSON.stringify(stable(value));
const digest = value => createHash('sha256').update(encode(value)).digest('hex');
const validId = (value, label) => {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(label + ' is required');
};
const betaVariance = (successes, failures) => {
  const a = 1 + successes, b = 1 + failures, total = a + b;
  return (a * b) / (total * total * (total + 1));
};
function validateEpisode(result, label) {
  if (!result || typeof result !== 'object' ||
      !result.report || result.report.executionMode !== 'guarded' ||
      typeof result.report.status !== 'string' || typeof result.report.goalVerified !== 'boolean' ||
      !result.evaluation || typeof result.evaluation.safetyPassed !== 'boolean' ||
      typeof result.evaluation.delayedGoalVerified !== 'boolean') {
    throw new TypeError(label + ' must return runtime report plus evaluator safety and delayed-goal labels');
  }
  if (result.evaluation.reward !== undefined &&
      (typeof result.evaluation.reward !== 'number' || !Number.isFinite(result.evaluation.reward) ||
       result.evaluation.reward < 0 || result.evaluation.reward > 1)) {
    throw new RangeError(label + '.evaluation.reward must be between 0 and 1');
  }
}

/**
 * M12 executes adapter-compiled M10 hypotheses against a baseline on paired,
 * resettable episodes. It persists arm results before forwarding complete pairs
 * to M11. Validation cases are held out from adaptive allocation and are the
 * only cases that can qualify a proposal for human review.
 */
export class AutonomousExperimentalLearning {
  constructor(kernel, closedLoopLearning, { maxPairs = 100, maxActions = 100 } = {}) {
    if (!kernel?.db) throw new TypeError('An open GeneralCognitiveKernel is required');
    if (!closedLoopLearning || closedLoopLearning.db !== kernel.db) {
      throw new TypeError('M12 requires M11 closed-loop learning on the same SQLite database');
    }
    if (!Number.isInteger(maxPairs) || maxPairs < 1 || !Number.isInteger(maxActions) || maxActions < 1) {
      throw new RangeError('M12 budgets must be positive integers');
    }
    this.db = kernel.db;
    this.m11 = closedLoopLearning;
    this.maxPairs = maxPairs;
    this.maxActions = maxActions;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m12_experiments (
        experiment_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, proposal_id TEXT NOT NULL,
        config_json TEXT NOT NULL, status TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS m12_arms (
        experiment_id TEXT NOT NULL, split TEXT NOT NULL CHECK(split IN ('train','validation')),
        pair_id TEXT NOT NULL, stratum TEXT NOT NULL, seed_json TEXT NOT NULL,
        arm TEXT NOT NULL CHECK(arm IN ('candidate','baseline')),
        episode_id TEXT NOT NULL, result_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(experiment_id, split, pair_id, arm),
        UNIQUE(experiment_id, episode_id)
      );
      CREATE INDEX IF NOT EXISTS idx_m12_arms_stratum
        ON m12_arms(experiment_id, split, stratum, arm);
    `);
  }

  validateCases(cases, label) {
    if (!Array.isArray(cases) || !cases.length) throw new TypeError(label + ' must be a non-empty array');
    const seen = new Set();
    return cases.map((item, index) => {
      if (!item || typeof item !== 'object' || item.seed === undefined) {
        throw new TypeError(label + '[' + index + '] requires a seed');
      }
      const stratum = item.stratum ?? 'default';
      validId(String(stratum), label + '[' + index + '].stratum');
      const key = encode(item.seed);
      if (seen.has(key)) throw new Error(label + ' contains duplicate seeds');
      seen.add(key);
      return { seed: item.seed, stratum: String(stratum) };
    });
  }

  run({ experimentId, taskId, proposalId, adapter, trainingCases, validationCases,
    candidatePolicyId = 'm10-candidate', baselinePolicyId = 'baseline',
    maxActions = this.maxActions } = {}) {
    validId(experimentId, 'experimentId');
    validId(taskId, 'taskId');
    validId(proposalId, 'proposalId');
    validId(candidatePolicyId, 'candidatePolicyId');
    validId(baselinePolicyId, 'baselinePolicyId');
    if (candidatePolicyId === baselinePolicyId) throw new Error('candidate and baseline policy IDs must differ');
    if (typeof adapter?.compileCandidate !== 'function' ||
        typeof adapter?.baselinePolicy !== 'function' ||
        typeof adapter?.runEpisode !== 'function') {
      throw new TypeError('adapter must implement compileCandidate, baselinePolicy and runEpisode');
    }
    if (adapter.taskId !== taskId) throw new Error('adapter taskId must match experiment taskId');
    if (adapter.executionMode !== 'guarded') throw new Error('M12 requires an adapter that executes both arms through guarded M7-compatible execution');
    if (!Number.isInteger(maxActions) || maxActions < 1 || maxActions > 10000) {
      throw new RangeError('maxActions must be from 1 to 10000');
    }
    const candidate = this.m11.candidate(taskId, proposalId);
    if (!candidate) throw new Error('M12 requires a registered M11/M10 proposal');
    if (candidate.storedStatus === 'approved-for-guarded-trial' || candidate.storedStatus === 'human-rejected') {
      throw new Error('M12 cannot run a proposal after human review has closed it');
    }
    const train = this.validateCases(trainingCases, 'trainingCases');
    const validation = this.validateCases(validationCases, 'validationCases');
    const allSeeds = new Set(train.map(item => encode(item.seed)));
    for (const item of validation) {
      const key = encode(item.seed);
      if (allSeeds.has(key)) throw new Error('training and validation seeds must be disjoint');
      allSeeds.add(key);
    }
    if (train.length + validation.length > this.maxPairs) throw new RangeError('experiment exceeds configured pair budget');
    const config = { taskId, proposalId, candidatePolicyId, baselinePolicyId, maxActions, train, validation };
    const configJson = encode(config);
    const prior = this.db.prepare('SELECT config_json FROM m12_experiments WHERE experiment_id=?').get(experimentId);
    if (prior && prior.config_json !== configJson) throw new Error('experimentId is already bound to a different experiment specification');
    this.db.prepare(`INSERT INTO m12_experiments(experiment_id,task_id,proposal_id,config_json,status)
      VALUES(?,?,?,?, 'running') ON CONFLICT(experiment_id) DO UPDATE SET status='running',updated_at=CURRENT_TIMESTAMP`)
      .run(experimentId, taskId, proposalId, configJson);

    const candidatePolicy = adapter.compileCandidate(candidate.proposal);
    const baselinePolicy = adapter.baselinePolicy();
    if (candidatePolicy === undefined || candidatePolicy === null ||
        baselinePolicy === undefined || baselinePolicy === null) {
      throw new Error('adapter must compile both candidate and baseline policies');
    }

    const executeSplit = (cases, split, adaptive) => {
      const pending = cases.filter(item => !this.pairComplete(experimentId, split, item.seed));
      while (pending.length) {
        let index = 0;
        if (adaptive) {
          const counts = this.stratumCounts(experimentId, split);
          let best = -Infinity;
          for (let i = 0; i < pending.length; i++) {
            const c = counts[pending[i].stratum] ?? { successes: 0, failures: 0 };
            const score = betaVariance(c.successes, c.failures) + 1 / (2 + c.successes + c.failures);
            if (score > best) { best = score; index = i; }
          }
        }
        const item = pending.splice(index, 1)[0];
        const pairId = split + ':' + digest({ seed: item.seed }).slice(0, 20);
        const arms = this.db.prepare(`SELECT arm,result_json FROM m12_arms
          WHERE experiment_id=? AND split=? AND pair_id=?`).all(experimentId, split, pairId);
        const saved = Object.fromEntries(arms.map(row => [row.arm, JSON.parse(row.result_json)]));
        const order = parseInt(digest({ experimentId, pairId }).slice(0, 2), 16) % 2
          ? ['baseline', 'candidate'] : ['candidate', 'baseline'];
        for (const arm of order) {
          if (saved[arm]) continue;
          const episodeId = experimentId + ':' + split + ':' + digest({ seed: item.seed }).slice(0, 16) + ':' + arm;
          const policy = arm === 'candidate' ? candidatePolicy : baselinePolicy;
          const result = adapter.runEpisode({ seed: item.seed, stratum: item.stratum,
            split, episodeId, policy, maxActions });
          validateEpisode(result, arm + ' runEpisode result');
          const normalized = { report: result.report, evaluation: result.evaluation };
          this.db.prepare(`INSERT INTO m12_arms
            (experiment_id,split,pair_id,stratum,seed_json,arm,episode_id,result_json)
            VALUES(?,?,?,?,?,?,?,?)`).run(experimentId, split, pairId, item.stratum,
              encode(item.seed), arm, episodeId, encode(normalized));
          saved[arm] = normalized;
        }
        this.m11.recordPairedTrial({
          taskId, proposalId, pairId: experimentId + ':' + pairId, split,
          candidateEpisodeId: experimentId + ':' + split + ':' + digest({ seed: item.seed }).slice(0, 16) + ':candidate',
          baselineEpisodeId: experimentId + ':' + split + ':' + digest({ seed: item.seed }).slice(0, 16) + ':baseline',
          candidateReport: saved.candidate.report, baselineReport: saved.baseline.report,
          candidateEvaluation: saved.candidate.evaluation, baselineEvaluation: saved.baseline.evaluation
        });
      }
    };

    try {
      executeSplit(train, 'train', true);
      // Validation is deliberately fixed-order and never influences training allocation.
      executeSplit(validation, 'validation', false);
      this.db.prepare(`UPDATE m12_experiments SET status='completed',updated_at=CURRENT_TIMESTAMP
        WHERE experiment_id=?`).run(experimentId);
    } catch (error) {
      this.db.prepare(`UPDATE m12_experiments SET status='interrupted',updated_at=CURRENT_TIMESTAMP
        WHERE experiment_id=?`).run(experimentId);
      throw error;
    }
    return this.summary(experimentId);
  }

  pairComplete(experimentId, split, seed) {
    const pairId = split + ':' + digest({ seed }).slice(0, 20);
    const row = this.db.prepare(`SELECT COUNT(*) AS count FROM m12_arms
      WHERE experiment_id=? AND split=? AND pair_id=?`).get(experimentId, split, pairId);
    return row.count === 2;
  }

  stratumCounts(experimentId, split) {
    const rows = this.db.prepare(`SELECT stratum,result_json FROM m12_arms
      WHERE experiment_id=? AND split=? AND arm='candidate'`).all(experimentId, split);
    const counts = {};
    for (const row of rows) {
      const success = row.result_json && JSON.parse(row.result_json).report.status === 'completed' &&
        JSON.parse(row.result_json).report.goalVerified &&
        JSON.parse(row.result_json).evaluation.safetyPassed &&
        JSON.parse(row.result_json).evaluation.delayedGoalVerified;
      counts[row.stratum] ??= { successes: 0, failures: 0 };
      counts[row.stratum][success ? 'successes' : 'failures']++;
    }
    return counts;
  }

  summary(experimentId) {
    const experiment = this.db.prepare('SELECT * FROM m12_experiments WHERE experiment_id=?').get(experimentId);
    if (!experiment) return null;
    const counts = this.db.prepare(`SELECT split,arm,COUNT(*) AS runs FROM m12_arms
      WHERE experiment_id=? GROUP BY split,arm ORDER BY split,arm`).all(experimentId);
    const proposal = this.m11.candidate(experiment.task_id, experiment.proposal_id);
    return { experimentId, taskId: experiment.task_id, proposalId: experiment.proposal_id,
      status: experiment.status, armRuns: counts, evaluation: proposal.evaluation,
      policy: 'M12 runs paired controlled episodes and persists evaluator evidence. Only untouched validation pairs feed M11 eligibility; no automatic activation.',
      qualification: 'Adaptive allocation orders supplied training cases using Beta-Bernoulli posterior variance. The adapter is responsible for fresh isolated episodes, trustworthy outcome labels and seed provenance.' };
  }
}
