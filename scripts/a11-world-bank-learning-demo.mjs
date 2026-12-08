import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainOsChatApplication } from "../brain-os/learning/chat-application.mjs";
import {
  createWorldBankIrelandPopulationValidator,
  fetchWorldBankIrelandPopulation
} from "../brain-os/learning/world-bank-ireland-population-validator.mjs";

const year = 2022;
const query = "What was Ireland's population in 2022 according to the World Bank?";
const directory = await mkdtemp(join(tmpdir(), "brain-os-a11-"));
const filePath = join(directory, "a11-world-bank-learning.sqlite");
let providerCalls = 0;

const provider = {
  providerId: "a11-demo-provider",
  async generate() {
    providerCalls++;
    return {
      provider: "a11-demo-provider",
      model: "deterministic-initial-answer",
      text: "Ireland's population in 2022 was 5,149,139."
    };
  }
};

try {
  const validateCandidate = createWorldBankIrelandPopulationValidator();
  const firstApp = createBrainOsChatApplication({
    filePath,
    provider,
    validateCandidate,
    principalId: "a11-demo-user",
    partitionId: "a11-demo-private"
  });

  const initial = await firstApp.answer(query);
  if (initial.result.epistemicStatus !== "hypothesis") {
    throw new Error("The unstructured initial answer should remain a hypothesis");
  }

  const feedback = await firstApp.recordFeedback({
    request: initial.request,
    result: initial.result,
    rating: "incorrect",
    comment: "Please check the World Bank's population series rather than the census count."
  });

  // This read supplies a proposed value. learnFromFeedback then independently
  // fetches the same fixed World Bank series again before any promotion.
  const observed = await fetchWorldBankIrelandPopulation({ year });
  const claim = {
    claimType: "world-bank-ireland-population",
    countryCode: "IRL",
    indicatorCode: "SP.POP.TOTL",
    year,
    value: observed.snapshot.value
  };
  const candidateText = JSON.stringify(claim);
  const candidateAnswer = `According to the World Bank's Population, total indicator, Ireland's ${year} midyear population was ${observed.snapshot.value.toLocaleString("en-IE")} people.`;

  const learned = await firstApp.learnFromFeedback({
    feedbackRef: feedback.knowledgeRef,
    candidateText,
    candidateAnswer
  });
  if (learned.status !== "promoted") {
    throw new Error("The World Bank-backed correction was not promoted: " + JSON.stringify(learned));
  }

  // Construct a fresh application adapter against the same SQLite file to
  // prove persistence/reuse after the first adapter has closed each operation.
  const restartedApp = createBrainOsChatApplication({
    filePath,
    provider,
    validateCandidate,
    principalId: "a11-demo-user",
    partitionId: "a11-demo-private"
  });
  const afterRestart = await restartedApp.answer(query);
  if (afterRestart.result.source !== "shared_memory" ||
      afterRestart.result.output.answer !== candidateAnswer ||
      providerCalls !== 1) {
    throw new Error("Restart did not reuse the validated correction from shared memory");
  }

  console.log("[A1.1 ACTUAL BRAIN-OS WORLD BANK LEARNING RUN]");
  console.log(JSON.stringify({
    application: "Ireland population fact-check",
    source: "World Bank Indicators API / World Development Indicators",
    request: initial.request,
    initialRuntimeResult: initial.result,
    feedbackObservation: {
      knowledgeRef: feedback.knowledgeRef,
      rating: "incorrect",
      epistemicStatus: "hypothesis",
      evidenceRefs: []
    },
    proposedClaim: claim,
    sourceObservationUsedToFormProposal: observed,
    learningResult: learned,
    runtimeResultAfterRestart: afterRestart.result,
    providerCalls
  }, null, 2));
} finally {
  await rm(directory, { recursive: true, force: true });
}
