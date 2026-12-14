import { resolve } from 'node:path';
import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { SemanticIntelligence } from './semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from './closed-loop-goal-learning.mjs';
import { AutonomousExperimentalLearning } from './autonomous-experimental-learning.mjs';

const kernel = new GeneralCognitiveKernel(resolve(process.env.BRAIN_OS_M12_DB ?? './brain-os-m12.sqlite'));
try {
  const semantic = new SemanticIntelligence(kernel);
  const closedLoop = new ClosedLoopGoalLearning(kernel, semantic);
  const experimental = new AutonomousExperimentalLearning(kernel, closedLoop);
  const taskId = 'm12-resource-delivery';
  for (let i = 0; i < 12; i++) {
    const success = i >= 6;
    semantic.recordExample(taskId, { cargoDelivered: success, energyRemaining: success ? 30 + i : 5 + i },
      { episodeId: taskId + '-label-' + i, outcome: success ? 'success' : 'failure' });
  }
  const proposal = semantic.proposeGoals(taskId).proposals.find(item => item.feature === 'cargoDelivered');
  if (!proposal) throw new Error('M10 did not propose the expected delivery hypothesis');
  const registered = closedLoop.registerProposal(taskId, proposal);
  const adapter = {
    taskId, executionMode: 'guarded',
    compileCandidate: hypothesis => ({ type: 'candidate', hypothesis }),
    baselinePolicy: () => ({ type: 'baseline' }),
    runEpisode({ seed, policy }) {
      // Synthetic deterministic environment fixture for CI plumbing only.
      const success = policy.type === 'candidate' ? seed % 8 !== 3 : seed % 8 < 3;
      return {
        report: { executionMode: 'guarded', status: success ? 'completed' : 'paused', goalVerified: success },
        evaluation: { safetyPassed: true, delayedGoalVerified: success,
          reward: success ? (policy.type === 'candidate' ? 0.9 : 0.7) : (policy.type === 'candidate' ? 0.1 : 0.2) }
      };
    }
  };
  const result = experimental.run({
    experimentId: 'm12-demo-v1', taskId, proposalId: registered.proposalId, adapter,
    trainingCases: Array.from({ length: 8 }, (_, i) => ({ seed: i + 1, stratum: i < 4 ? 'early' : 'late' })),
    validationCases: Array.from({ length: 8 }, (_, i) => ({ seed: 100 + i, stratum: 'held-out' }))
  });
  console.log(JSON.stringify({
    milestone: 'M12 — autonomous experimental learning',
    result,
    evidenceQualification: 'This CI demo uses a deterministic synthetic adapter. It validates paired execution, persistence, adaptive training-case ordering and held-out M11 evidence ingestion. It is not a real-world benchmark, causal proof or AGI result.'
  }, null, 2));
} finally {
  kernel.close();
}
