import { resolve } from 'node:path';
import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { SemanticIntelligence } from './semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from './closed-loop-goal-learning.mjs';
import { AutonomousExperimentalLearning } from './autonomous-experimental-learning.mjs';
import { runM13RealEnvironmentExperiment } from './m13-real-environment-learning.mjs';

const databasePath = resolve(process.env.BRAIN_OS_M13_DB ?? './brain-os-m13.sqlite');
const kernel = new GeneralCognitiveKernel(databasePath);
try {
  const semantic = new SemanticIntelligence(kernel);
  const closedLoop = new ClosedLoopGoalLearning(kernel, semantic);
  const experimental = new AutonomousExperimentalLearning(kernel, closedLoop, {
    maxPairs: 40, maxActions: 180
  });
  const report = runM13RealEnvironmentExperiment({
    databasePath, kernel, semanticIntelligence: semantic,
    closedLoopLearning: closedLoop, experimentalLearning: experimental
  });
  console.log(JSON.stringify(report, null, 2));
} finally {
  kernel.close();
}
