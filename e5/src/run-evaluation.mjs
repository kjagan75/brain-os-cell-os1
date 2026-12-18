import { evaluateHeldOut, evaluateSeedSuite } from "./evaluator.mjs";

const standard = evaluateSeedSuite({ seeds: [11, 23, 41, 59, 73, 89, 101, 127] });
const vocabularyShift = evaluateHeldOut({
  seed: 211, heldOutSeed: 100211, trainObservations: 4,
  heldOutObservations: 3, entitiesPerFamily: 3, heldOutVocabularyEpoch: 1
});
const report = {
  schemaVersion: 2,
  protocol: "E5 independent held-out evaluation; evaluator-only latent truth",
  standard,
  completeVocabularyReplacement: {
    protocol: vocabularyShift.protocol,
    metrics: vocabularyShift.metrics,
    familyCountAfterTraining: vocabularyShift.familyCountAfterTraining,
    familyCountAfterHeldOut: vocabularyShift.familyCountAfterHeldOut,
    newFamiliesDuringHeldOut: vocabularyShift.newFamiliesDuringHeldOut,
    diagnostics: vocabularyShift.diagnostics
  }
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
