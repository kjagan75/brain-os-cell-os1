import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runReasoning } from '../../../brain-os/reasoning/reasoning-engine.mjs';
import { makeM13Cases } from './m13-real-environment-learning.mjs';
import { runM15PlannerExperiment } from './m15-planner-experiment.mjs';
import { createM15ActionSelector } from './m15-multistep-planner.mjs';
import { buildM16ReasoningInput } from './m16-integrated-intelligence.mjs';
import { buildM16WorldModel } from './m16-world-model-demo.mjs';

const root = resolve(process.env.BRAIN_OS_M16_DIR ?? '.');
mkdirSync(root, { recursive: true });
const trainingCases = makeM13Cases(16501, 16);
const validationCases = makeM13Cases(17501, 40);
const experiment = runM15PlannerExperiment({
  controlDatabasePath: resolve(root, 'm16-control.sqlite'),
  treatmentDatabasePath: resolve(root, 'm16-treatment.sqlite'),
  trainingCases, validationCases,
  actionSelectorFactory: createM15ActionSelector,
  milestone: 'M16.1 — integrated learning, reasoning and planning prototype'
});
const worldModel = buildM16WorldModel(resolve(root, 'm16-treatment.sqlite'), experiment.learnedMechanismEvidence);
const reasoningInput = buildM16ReasoningInput(experiment.learnedMechanismEvidence);
reasoningInput.facts.push(...worldModel.facts);
const reasoning = runReasoning(reasoningInput);
const report = {
  milestone: 'M16.1 — integrated intelligence prototype',
  pipeline: ['observe', 'learn', 'remember', 'predict', 'reason', 'plan', 'act', 'evaluate'],
  reusedCapabilities: ['M10 semantic evidence', 'M11 held-out gate', 'M12 paired experiment',
    'M13 environment learning', 'M14 exploration', 'M15 predictive planning',
    'RE v1 symbolic inference', 'SQLite persistence'],
  experiment,
  worldModel,
  reasoning: {
    status: reasoning.status, derivedFacts: reasoning.derivedFacts,
    proofTrace: reasoning.proofTrace, contradictions: reasoning.contradictions,
    inputFactCount: reasoning.metrics.inputFactCount, ruleCount: reasoning.metrics.ruleCount
  },
  acceptance: {
    disjointTrainingValidation: experiment.design.disjointTrainingValidation,
    identicalSeedsAcrossArms: experiment.design.identicalSeedsAcrossArms,
    validationModelFrozen: experiment.design.validationModelFrozen,
    proofTracePresent: reasoning.proofTrace.length > 0,
    inferredConclusion: reasoning.derivedFacts.some(fact => fact.predicate === 'planner_requires_replanning'),
    worldModelAssertionsPresent: worldModel.assertions.length > 0 && worldModel.facts.length > 0,
    worldModelEventPresent: worldModel.events.length === 1
  },
  qualification: 'Controlled simulator-grounded integration experiment. It demonstrates a learned transition feeding explicit symbolic inference and paired held-out planning comparison. It does not establish open-domain reasoning, arbitrary transfer, causal discovery or AGI.'
};
if (Object.values(report.acceptance).some(value => value === false)) {
  throw new Error('M16 acceptance gate failed: ' + JSON.stringify(report.acceptance));
}
console.log(JSON.stringify(report, null, 2));
