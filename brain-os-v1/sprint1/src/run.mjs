import { resolve } from "node:path";
import { Sprint1Agent, evaluateGoalPolicy, evaluatePredictionError, evaluateRandomPolicy, evaluateGoalTransfer } from "./agent.mjs";
import { createBootstrapSequence, observeWorld } from "./world.mjs";
import { runRetrievalExperiment } from "./retrieval-experiment.mjs";
import { runLearnedActionUtilityExperiment } from "./learned-action-utility.mjs";
import { runMultiStepActionValueExperiment } from "./multi-step-action-value.mjs";
import { runRepeatedRolloutTargetVarianceDiagnostic } from "./repeated-rollout-target-variance.mjs";
import { runStateActionRepresentationDiagnostic } from "./state-action-representation-diagnostic.mjs";
import { runGoalRelativeValidation } from "./goal-relative-validation.mjs";

const databasePath = resolve(process.env.BRAIN_OS_SPRINT1_DB ?? "./brain-os-sprint1.sqlite");
const goalObservation = observeWorld([0, 0]);
const agent = new Sprint1Agent(databasePath);
let bootstrapped = false;
if (!agent.restore()) {
  agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 260 }));
  bootstrapped = true;
}
const explainedVariance = agent.pca.explainedVariance;
const prediction = evaluatePredictionError(agent, { seed: 9001, steps: 100 });
const memorySweep = [
  { name: "wide", maxDistance: 0.45, bandwidth: 0.18 },
  { name: "medium", maxDistance: 0.20, bandwidth: 0.08 },
  { name: "tight", maxDistance: 0.10, bandwidth: 0.04 },
  { name: "very-tight", maxDistance: 0.05, bandwidth: 0.02 }
].map(config => ({ name: config.name, ...evaluatePredictionError(agent, { seed: 9001, steps: 100, memoryOptions: config }) }));
const policy = [];
const goalTransfer = evaluateGoalTransfer(agent);
const rigorousRetrieval = runRetrievalExperiment(agent);
const actionUtility = runLearnedActionUtilityExperiment(agent);
const multiStepActionValue = runMultiStepActionValueExperiment(agent);
const repeatedRolloutTargetVariance = runRepeatedRolloutTargetVarianceDiagnostic(agent);
const stateActionRepresentation = runStateActionRepresentationDiagnostic(agent);
const goalRelativeValidation = runGoalRelativeValidation(agent);
const goalRelativeIndependentReplication = runGoalRelativeValidation(agent,{
  trainingSeeds:Array.from({length:32},(_,i)=>18400+i),
  sameDynamicsSeeds:Array.from({length:24},(_,i)=>18500+i),
  changedDynamicsSeeds:Array.from({length:24},(_,i)=>18600+i),
  alternateObservationSeeds:Array.from({length:24},(_,i)=>18700+i)
});
for (let seed = 9100; seed < 9120; seed += 1) {
  const learned = evaluateGoalPolicy(agent, { seed, steps: 35, goalObservation });
  const random = evaluateRandomPolicy(agent, { seed, steps: 35, goalObservation });
  policy.push({ seed, learnedImprovement: learned.initialDistance - learned.finalDistance, randomImprovement: random.initialDistance - random.finalDistance });
}
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const evaluation = {
  heldOutEpisodes: policy.length,
  meanLearnedGoalImprovement: mean(policy.map(row => row.learnedImprovement)),
  meanRandomGoalImprovement: mean(policy.map(row => row.randomImprovement)),
  learnedWins: policy.filter(row => row.learnedImprovement > row.randomImprovement).length,
  policyResults: policy
};
const beforeOnline = { updates: agent.model.updates, experiences: agent.memory.experienceCount };
for (let episode = 0; episode < 8; episode += 1) {
  agent.runEpisode({ seed: 10000 + episode, episode: episode + 1, steps: 30, goalObservation });
}
const afterOnline = { updates: agent.model.updates, experiences: agent.memory.experienceCount };
agent.close();

const restarted = new Sprint1Agent(databasePath);
const restored = restarted.restore();
const afterRestart = {
  restored, updates: restarted.model.updates, experiences: restarted.memory.experienceCount,
  prediction: restarted.model.predict(restarted.encode(goalObservation), 0.5)
};
for (let episode = 0; episode < 2; episode += 1) {
  restarted.runEpisode({ seed: 11000 + episode, episode: 9 + episode, steps: 30, goalObservation });
}
const continued = {
  updates: restarted.model.updates, experiences: restarted.memory.experienceCount,
  additionalUpdatesAfterRestart: restarted.model.updates - afterRestart.updates
};
restarted.close();

console.log(JSON.stringify({
  experiment: "SPRINT-1 integrated multi-sensor observe-represent-remember-predict-experiment-act-evaluate-learn loop",
  databasePath, bootstrapped,
  representation: { rawSensorChannels: 4, learnedFactors: 2, explainedVariance },
  heldOutPrediction: prediction,
  memorySweep,
  goalTransfer,
  rigorousRetrieval,
  actionUtility,
  multiStepActionValue,
  repeatedRolloutTargetVariance,
  stateActionRepresentation,
  goalRelativeValidation,
  goalRelativeIndependentReplication,
  heldOutPolicyComparison: evaluation,
  onlineLearning: { before: beforeOnline, after: afterOnline },
  restart: { ...afterRestart, continued },
  limits: [
    "Synthetic controlled environment; not evidence of general intelligence.",
    "The held-out policy comparison is descriptive and is not assumed to beat random.",
    "The environment hidden state and transition equations are unavailable to the learner."
  ]
}, null, 2));
