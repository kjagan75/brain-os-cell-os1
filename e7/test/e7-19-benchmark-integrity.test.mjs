import test from "node:test";
import assert from "node:assert/strict";
import { runE719Benchmark } from "../src/e7-19-benchmark-integrity.mjs";

test("E7.19 removes family-coded markers and uses reusable compositional attributes", () => {
  const result = runE719Benchmark();
  assert.equal(result.split.trainingWorlds, 8);
  assert.equal(result.split.validationWorlds, 8);
  assert.equal(result.split.testWorlds, 8);
  assert.equal(result.split.trainingEntities, 144);
  assert.equal(result.split.validationEntities, 192);
  assert.equal(result.split.testEntities, 192);
  assert.equal(result.split.disjointWorlds, true);
  assert.equal(result.split.disjointEntities, true);
  assert.deepEqual(result.learnerInputContract, {
    evaluatorLabelsExcluded: true,
    worldSeedsAndSplitLabelsExcluded: true,
    familySpecificMarkersRemoved: true,
    reusableFeatureValues: true,
    evaluatorTruthSeparate: true
  });
  for (const entries of Object.values(result.featureReuse)) {
    assert.ok(entries.every(entry => entry.concepts.length === 2));
  }
});

test("E7.19 transfers known compositions and abstains on an unseen composition", () => {
  const result = runE719Benchmark();
  assert.equal(result.prototypeTransfer.falsePositive, 0);
  assert.equal(result.prototypeTransfer.precision, 1);
  assert.ok(result.prototypeTransfer.f1 > 0.9);
  assert.equal(result.novelComposition.expected, 48);
  assert.equal(result.novelComposition.abstained, 48);
  assert.equal(result.novelComposition.rate, 1);
  assert.equal(result.diagnostics.uninformativeEntities.expected, 8);
  assert.equal(result.diagnostics.uninformativeEntities.abstained, 8);
  assert.equal(result.gates.novelCompositionAbstained, true);
  assert.equal(result.gates.uninformativeEvidenceAbstained, true);
  assert.equal(result.gates.noFalseMergeOnKnownConcepts, true);
  assert.equal(result.gates.inputOrderInvariant, true);
  assert.equal(result.perWorld.length, 8);
  assert.ok(result.perWorld.every(world =>
    world.novelCompositionEntities === 6 && world.novelCompositionAbstained === 6));
});

test("E7.19 beats single-cue controls without relying on an empty exact-signature baseline", () => {
  const result = runE719Benchmark();
  assert.ok(Object.values(result.baselines.singleCue).every(item =>
    result.prototypeTransfer.f1 > item.f1));
  assert.equal(result.baselines.exactSignature.coverage, 0);
  assert.equal(result.baselines.exactSignature.precision, null);
  assert.equal(result.baselines.allAbstain.coverage, 0);
  assert.equal(Object.keys(result.baselines.pairwiseConjunction).length, 3);
  assert.equal(result.baselines.pairwiseConjunction["geometry+response"].f1, result.prototypeTransfer.f1);
  assert.equal(result.gates.pairwiseConjunctionBaselinesReported, true);
  assert.equal(result.gates.pairwiseConjunctionComparisonReported, true);
  assert.equal(result.gates.knownConceptTransferBeatsSingleCue, true);
});

test("E7.19 metrics are invariant to frame input order", () => {
  const forward = runE719Benchmark();
  const reversed = runE719Benchmark({ reverseFrames: true });
  assert.deepEqual(reversed.prototypeTransfer, forward.prototypeTransfer);
  assert.deepEqual(reversed.validationTransfer, forward.validationTransfer);
  assert.deepEqual(reversed.novelComposition, forward.novelComposition);
  assert.deepEqual(reversed.baselines, forward.baselines);
});
