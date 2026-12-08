import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainOsChatApplication } from "../brain-os/learning/chat-application.mjs";
import {
  createIrelandPopulationComparisonValidator,
  fetchCsoIreland2022CensusPopulation,
  fetchWorldBankIreland2022MidyearPopulation
} from "../brain-os/learning/ireland-population-comparison-validator.mjs";

const query = "Compare Ireland's 2022 CSO census population with the World Bank midyear population estimate.";
const directory = await mkdtemp(join(tmpdir(), "brain-os-a12-"));
const filePath = join(directory, "a12-population-comparison.sqlite");
let providerCalls = 0;
const provider = {
  providerId: "a12-demo-provider",
  async generate() {
    providerCalls++;
    return {
      provider: "a12-demo-provider",
      model: "deterministic-initial-answer",
      text: "The CSO census count and World Bank midyear estimate should be identical."
    };
  }
};

try {
  const validateCandidate = createIrelandPopulationComparisonValidator();
  const app = createBrainOsChatApplication({
    filePath, provider, validateCandidate, applicationId: "ireland-population-comparison",
    principalId: "a12-demo-user", partitionId: "a12-demo-private"
  });
  const initial = await app.answer(query);
  if (initial.result.epistemicStatus !== "hypothesis") {
    throw new Error("Initial unverified comparison must remain a hypothesis");
  }
  const feedback = await app.recordFeedback({
    request: initial.request, result: initial.result,
    rating: "incorrect",
    comment: "These are different measures: Census Night count versus a midyear estimate."
  });

  // Independent observations form the proposed structured claim.
  const [cso, worldBank] = await Promise.all([
    fetchCsoIreland2022CensusPopulation(),
    fetchWorldBankIreland2022MidyearPopulation()
  ]);
  const claim = {
    claimType: "ireland-population-measure-comparison",
    year: 2022,
    csoCensusCount: cso.snapshot.value,
    worldBankMidyearEstimate: worldBank.snapshot.value
  };
  const candidateText = JSON.stringify(claim);
  const learned = await app.learnFromFeedback({
    feedbackRef: feedback.knowledgeRef,
    candidateText
  });
  if (learned.status !== "promoted") {
    throw new Error("Two-source comparison was not promoted: " + JSON.stringify(learned));
  }

  // New adapter, same persistent store: no second provider call should be needed.
  const restarted = createBrainOsChatApplication({
    filePath, provider, validateCandidate, applicationId: "ireland-population-comparison",
    principalId: "a12-demo-user", partitionId: "a12-demo-private"
  });
  const afterRestart = await restarted.answer(query);
  if (afterRestart.result.source !== "shared_memory" ||
      afterRestart.result.output.answer !== learned.answer ||
      providerCalls !== 1) {
    throw new Error("A1.2 comparison was not reused after SQLite restart");
  }

  console.log("[A1.2 ACTUAL BRAIN-OS TWO-SOURCE COMPARISON RUN]");
  console.log(JSON.stringify({
    application: "Ireland population measure comparison",
    request: initial.request,
    initialRuntimeResult: initial.result,
    feedbackObservation: {
      knowledgeRef: feedback.knowledgeRef,
      rating: "incorrect",
      epistemicStatus: "hypothesis",
      evidenceRefs: []
    },
    proposedClaim: claim,
    sourceObservationsUsedToFormProposal: { cso, worldBank },
    learningResult: learned,
    runtimeResultAfterRestart: afterRestart.result,
    providerCalls
  }, null, 2));
} finally {
  await rm(directory, { recursive: true, force: true });
}
