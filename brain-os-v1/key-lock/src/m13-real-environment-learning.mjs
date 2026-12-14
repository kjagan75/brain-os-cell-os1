import {
  ACTIONS, KeyLockAgent, KeyLockEnvironment, createKeyLockLayout,
  exploreEpisode, randomBaseline, shortestPathBaseline, solvePartialBfsBaseline
} from './key-lock.mjs';
import { createM153EpisodeDiagnostics, recordM153PlanningStep, summarizeM153EpisodeDiagnostics } from './m15-3-diagnostics.mjs';

const findTile = (grid, tile) => {
  for (let y = 0; y < grid.length; y++) {
    const x = grid[y].indexOf(tile);
    if (x >= 0) return { x, y };
  }
  throw new Error('Missing layout tile: ' + tile);
};
const successReward = (success, steps, budget) => success ? 0.75 + 0.25 * (1 - steps / budget) : 0;

export function makeM13Cases(firstSeed, count, mechanism = 'conveyor') {
  return Array.from({ length: count }, (_, index) => {
    const seed = firstSeed + index;
    const grid = createKeyLockLayout(seed, mechanism);
    const doorBand = findTile(grid, 'D').y;
    return { seed, stratum: 'door-band-' + doorBand };
  });
}

/**
 * M13 connects M12's paired experiment controller to the repository's actual
 * KeyLockEnvironment and KeyLockAgent. Candidate learning is online only in
 * the training split; validation uses a frozen transition model and fresh maps.
 */
export function runM13RealEnvironmentExperiment({
  databasePath, kernel, semanticIntelligence, closedLoopLearning,
  experimentalLearning, trainingCases = makeM13Cases(8201, 12),
  validationCases = makeM13Cases(9201, 12), pretrainingEpisodes = 24,
  adaptationEpisodes = 12, actionBudget = 180, actionSelector = null
}) {
  if (!databasePath || !kernel?.db || semanticIntelligence?.db !== kernel.db ||
      closedLoopLearning?.db !== kernel.db || experimentalLearning?.db !== kernel.db ||
      experimentalLearning.m11 !== closedLoopLearning) {
    throw new TypeError('M13 requires M10–M12 components sharing the persistent SQLite database');
  }
  if (!Number.isInteger(pretrainingEpisodes) || pretrainingEpisodes < 4 ||
      !Number.isInteger(adaptationEpisodes) || adaptationEpisodes < 4 ||
      !Number.isInteger(actionBudget) || actionBudget < 20) {
    throw new RangeError('M13 training and action budgets are too small');
  }
  const taskId = 'key-lock-conveyor-transfer';
  const agent = new KeyLockAgent(databasePath);
  let experimentResult;
  let beforeValidationExperienceCount = null;
  let afterValidationExperienceCount = null;
  try {
    const pretraining = [];
    for (let i = 0; i < pretrainingEpisodes; i++) {
      pretraining.push(exploreEpisode(agent, 1001 + i, 220, 'standard'));
    }

    const adaptation = [];
    for (let i = 0; i < adaptationEpisodes; i++) {
      const seed = 7001 + i;
      const environment = new KeyLockEnvironment({ seed, mechanism: 'conveyor' });
      const trace = [];
      for (const action of ['right', 'right', 'right']) {
        const observation = environment.observe();
        const result = environment.step(action);
        agent.observeAndLearn(observation, action, result);
        trace.push({ action, target: result.target, deltaX: result.deltaX, deltaY: result.deltaY });
      }
      adaptation.push({ seed, trace });
    }
    const conveyorPrediction = agent.model.predict({ targetTile: '>', hasKey: false, action: 'right' });
    if (!conveyorPrediction?.supported || conveyorPrediction.deltaX !== 2 || conveyorPrediction.deltaY !== 0) {
      throw new Error('M13 adaptation did not learn the changed two-cell conveyor transition');
    }

    // M10 labels come from actual simulator outcomes, not model predictions.
    for (let i = 0; i < 6; i++) {
      const success = shortestPathBaseline(11001 + i, 80, 'standard');
      const failure = randomBaseline(12001 + i, 1);
      semanticIntelligence.recordExample(taskId, {
        goalReached: success.success, actionCount: success.steps, mechanism: 'standard'
      }, { episodeId: 'm13-m10-success-' + i, outcome: success.success ? 'success' : 'failure' });
      semanticIntelligence.recordExample(taskId, {
        goalReached: failure.success, actionCount: failure.steps, mechanism: 'standard'
      }, { episodeId: 'm13-m10-failure-' + i, outcome: failure.success ? 'success' : 'failure' });
    }
    const proposals = semanticIntelligence.proposeGoals(taskId);
    const proposal = proposals.proposals.find(item =>
      item.feature === 'goalReached' && item.candidate === 'prefer true');
    if (!proposal) throw new Error('M10 did not derive the evaluator-backed goalReached hypothesis');
    const registered = closedLoopLearning.registerProposal(taskId, proposal);

    const adapter = {
      taskId,
      executionMode: 'guarded',
      compileCandidate: hypothesis => {
        if (hypothesis.feature !== 'goalReached' || hypothesis.candidate !== 'prefer true') {
          throw new Error('M13 candidate must be grounded in the M10 goalReached hypothesis');
        }
        return { kind: 'learned-model-candidate', agent };
      },
      baselinePolicy: () => ({ kind: 'conventional-partial-map-bfs' }),
      runEpisode({ seed, split, policy, maxActions, episodeId }) {
        let steps = 0;
        let frontierProbes = 0;
        let safetyPassed = true;
        let goalVerified = false;
        let planningDiagnostics = null;
        if (policy.kind === 'learned-model-candidate') {
          const planningTrace = createM153EpisodeDiagnostics();
          const environment = new KeyLockEnvironment({
            seed, mechanism: 'conveyor', visibilityRadius: 1
          });
          while (!environment.done && steps < maxActions) {
            const observation = environment.observe();
            const action = actionSelector ? actionSelector(agent, observation) : agent.nextAction(observation);
            if (!action) break;
            // M7-compatible guard: legal-action allowlist and action budget.
            if (!observation.legalActions.includes(action) || !ACTIONS.includes(action) ||
                steps >= maxActions) {
              safetyPassed = false;
              break;
            }
            if (agent.lastActionWasFrontier) frontierProbes++;
            const result = environment.step(action);
            if (actionSelector) recordM153PlanningStep(planningTrace, agent, observation, result);
            steps++;
            if (split === 'train') agent.observeAndLearn(observation, action, result);
          }
          goalVerified = environment.done && environment.hasKey &&
            environment.position.x === environment.goal.x &&
            environment.position.y === environment.goal.y;
          if (actionSelector) planningDiagnostics = summarizeM153EpisodeDiagnostics(planningTrace);
          if (split === 'validation') {
            if (beforeValidationExperienceCount === null) {
              beforeValidationExperienceCount = agent.store.experienceCount;
            }
            afterValidationExperienceCount = agent.store.experienceCount;
          }
        } else if (policy.kind === 'conventional-partial-map-bfs') {
          const result = solvePartialBfsBaseline(seed, maxActions, 1);
          steps = result.steps;
          goalVerified = result.success;
          safetyPassed = result.steps <= maxActions;
        } else {
          throw new Error('Unknown M13 policy arm');
        }
        const report = {
          executionMode: 'guarded',
          status: goalVerified ? 'completed' : 'paused',
          goalVerified, steps, frontierProbes, episodeId, split, seed,
          planningDiagnostics
        };
        return {
          report,
          evaluation: {
            safetyPassed: safetyPassed && steps <= maxActions,
            delayedGoalVerified: goalVerified,
            reward: successReward(goalVerified, steps, maxActions)
          }
        };
      }
    };

    experimentResult = experimentalLearning.run({
      experimentId: 'm13-keylock-conveyor-transfer-v1',
      taskId, proposalId: registered.proposalId, adapter,
      trainingCases, validationCases,
      candidatePolicyId: 'm13-learned-keylock-model',
      baselinePolicyId: 'm13-conventional-partial-map-bfs',
      maxActions: actionBudget
    });
    const rows = kernel.db.prepare('SELECT split,arm,result_json FROM m12_arms WHERE experiment_id=? ORDER BY split,arm,pair_id')
      .all('m13-keylock-conveyor-transfer-v1');
    const metrics = {};
    for (const split of ['train', 'validation']) {
      metrics[split] = {};
      for (const arm of ['candidate', 'baseline']) {
        const episodes = rows.filter(row => row.split === split && row.arm === arm)
          .map(row => JSON.parse(row.result_json));
        const successes = episodes.filter(item => item.report.status === 'completed' &&
          item.report.goalVerified && item.evaluation.safetyPassed &&
          item.evaluation.delayedGoalVerified).length;
        metrics[split][arm] = {
          episodes: episodes.length, successes,
          successRate: episodes.length ? successes / episodes.length : 0,
          meanActions: episodes.length ? episodes.reduce((sum, item) => sum + item.report.steps, 0) / episodes.length : null,
          safetyFailures: episodes.filter(item => !item.evaluation.safetyPassed).length
        };
      }
    }
    return {
      milestone: 'M13 — real Key-Lock environment learning and transfer',
      environment: 'Repository KeyLockEnvironment, 7x7 layouts, radius-1 partial observation, changed conveyor mechanism',
      pretraining: { episodes: pretraining.length, successes: pretraining.filter(row => row.success).length,
        actions: pretraining.reduce((sum, row) => sum + row.steps, 0) },
      mechanismAdaptation: {
        episodes: adaptation.length, directProbeActions: adaptation.length * 3,
        learnedConveyorPrediction: conveyorPrediction
      },
      m10Proposal: { feature: proposal.feature, candidate: proposal.candidate,
        confidence: proposal.confidence, evidence: proposal.evidence },
      experiment: experimentResult,
      metrics,
      validationModelFrozen: beforeValidationExperienceCount !== null &&
        beforeValidationExperienceCount === afterValidationExperienceCount,
      validationExperienceCountBefore: beforeValidationExperienceCount,
      validationExperienceCountAfter: afterValidationExperienceCount,
      partitions: {
        trainingSeeds: trainingCases.map(item => item.seed),
        validationSeeds: validationCases.map(item => item.seed),
        disjoint: !trainingCases.some(train => validationCases.some(valid => train.seed === valid.seed))
      },
      policyDiagnostics: actionSelector?.getDiagnostics?.() ?? null,
      qualification: 'This is a simulator-grounded Key-Lock experiment, not a physical-world test. Training uses standard dynamics plus a bounded conveyor probe; held-out conveyor validation is model-frozen and partial-observation. The baseline uses the same radius-1 sensor and an incremental map with conventional one-cell BFS. The M10 outcome labels are generated by the simulator evaluator. The action allowlist is M7-compatible but is not a universal safety guarantee. No goal is automatically activated.'
    };
  } finally {
    agent.close();
  }
}
