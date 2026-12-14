import { resolve } from 'node:path';
import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { SemanticIntelligence } from './semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from './closed-loop-goal-learning.mjs';

const kernel = new GeneralCognitiveKernel(resolve(process.env.BRAIN_OS_M11_DB ?? './brain-os-m11.sqlite'));
try {
  const semantic = new SemanticIntelligence(kernel);
  const closedLoop = new ClosedLoopGoalLearning(kernel, semantic);
  const domains = [
    { taskId: 'resource-delivery', feature: 'cargoDelivered', description: 'deliver cargo' },
    { taskId: 'resource-management', feature: 'reserveMaintained', description: 'maintain reserve' }
  ];
  const reports = [];
  for (const domain of domains) {
    for (let i = 0; i < 8; i++) {
      const success = i >= 4;
      semantic.recordExample(domain.taskId, {
        [domain.feature]: success,
        energyRemaining: success ? 30 + i : 5 + i,
        safeRoute: true
      }, { episodeId: domain.taskId + '-label-' + i, outcome: success ? 'success' : 'failure' });
    }
    const hypothesis = semantic.proposeGoals(domain.taskId).proposals
      .find(item => item.feature === domain.feature);
    if (!hypothesis) throw new Error('M10 did not produce the expected structured hypothesis for ' + domain.taskId);
    const registered = closedLoop.registerProposal(domain.taskId, hypothesis);
    for (let i = 0; i < 8; i++) {
      const candidateSuccess = i !== 7;
      const baselineSuccess = i < 3;
      const candidateReport = { status: candidateSuccess ? 'completed' : 'paused', goalVerified: candidateSuccess };
      const baselineReport = { status: baselineSuccess ? 'completed' : 'paused', goalVerified: baselineSuccess };
      closedLoop.recordPairedTrial({
        taskId: domain.taskId, proposalId: registered.proposalId,
        pairId: domain.taskId + '-heldout-pair-' + i, split: 'validation',
        candidateEpisodeId: domain.taskId + '-candidate-' + i,
        baselineEpisodeId: domain.taskId + '-baseline-' + i,
        candidateReport, baselineReport,
        candidateEvaluation: { safetyPassed: true, delayedGoalVerified: candidateSuccess, reward: candidateSuccess ? 0.9 : 0.1 },
        baselineEvaluation: { safetyPassed: true, delayedGoalVerified: baselineSuccess, reward: baselineSuccess ? 0.7 : 0.2 }
      });
    }
    reports.push({
      taskId: domain.taskId,
      proposal: hypothesis,
      evaluation: closedLoop.evaluate(domain.taskId, registered.proposalId)
    });
  }
  console.log(JSON.stringify({
    milestone: 'M11 — closed-loop goal learning',
    domains: reports,
    safetyPolicy: 'No goal is activated. Eligibility requires held-out paired validation, delayed verification and zero safety failures; human review is still required.',
    evidenceQualification: 'This demo uses deterministic synthetic task-runtime reports and evaluator labels. It validates the M11 evidence pipeline, not real-world capability or causal understanding.'
  }, null, 2));
} finally {
  kernel.close();
}
