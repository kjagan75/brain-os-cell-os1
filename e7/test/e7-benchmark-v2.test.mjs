import test from "node:test";
import assert from "node:assert/strict";
import {
  discoverAbstractions, classifyAbstraction, compareActiveExploration, runAdversarialScenarios,
  runTemporalEvidenceBenchmark, runE79ToE712Benchmark
} from "../src/e7-benchmark-v2.mjs";

test("abstraction discovery uses only observed properties and keeps distinct families apart", () => {
  const frame = { observationId: "heldout", entities: [
    { id: "a1", trackToken: "a1", familyLabel: "DO-NOT-USE", facts: {
      modality: { status: "present", value: "electrical" },
      interface: { status: "present", value: "analog" }
    }},
    { id: "a2", trackToken: "a2", familyLabel: "DO-NOT-USE", facts: {
      modality: { status: "present", value: "electrical" },
      interface: { status: "present", value: "analog" }
    }},
    { id: "b1", trackToken: "b1", familyLabel: "DO-NOT-USE", facts: {
      modality: { status: "present", value: "mechanical" },
      interface: { status: "present", value: "rotary" }
    }}
  ]};
  const result = discoverAbstractions([frame]);
  assert.equal(result.length, 2);
  assert.equal(result.reduce((sum, item) => sum + item.support, 0), 3);
  assert.ok(result.every(item => !Object.hasOwn(item, "familyLabel")));
  const transfer = classifyAbstraction({ id: "new", facts: {
    modality: { status: "present", value: "electrical" },
    interface: { status: "present", value: "analog" }
  }}, result, { minimumSimilarity: 0.6 });
  assert.equal(transfer.abstained, false);
});

test("abstraction discovery never joins reused tracking tokens across episodes", () => {
  const frames = [
    { episodeId: "episode-a", observationId: "a", entities: [
      { id: "local-a", trackToken: "reused", facts: {
        x: { status: "present", value: 1 }, y: { status: "present", value: 2 }
      }}
    ]},
    { episodeId: "episode-b", observationId: "b", entities: [
      { id: "local-b", trackToken: "reused", facts: {
        x: { status: "present", value: 9 }, y: { status: "present", value: 10 }
      }}
    ]}
  ];
  const abstractions = discoverAbstractions(frames);
  assert.equal(abstractions.length, 2);
  assert.deepEqual(abstractions.map(item => item.prototype.x).sort(), [1, 9]);
  assert.ok(abstractions.every(item => item.support === 1));
});

test("abstraction prototypes exclude contested values and present-absent conflicts", () => {
  const frames = [
    { episodeId: "episode-a", observationId: "first", entities: [
      { id: "local", trackToken: "track", facts: {
        stable: { status: "present", value: "yes" },
        disputed: { status: "present", value: "yes" }
      }}
    ]},
    { episodeId: "episode-a", observationId: "second", entities: [
      { id: "local", trackToken: "track", facts: {
        stable: { status: "present", value: "yes" },
        disputed: { status: "absent" }
      }}
    ]}
  ];
  const [abstraction] = discoverAbstractions(frames);
  assert.equal(abstraction.prototype.stable, "yes");
  assert.equal(Object.hasOwn(abstraction.prototype, "disputed"), false);
});

test("abstraction discovery rejects underspecified one-cue merges", () => {
  const frame = { entities: [
    { id: "a", facts: { shared: { status: "present", value: 1 }, x: { status: "present", value: 2 } } },
    { id: "b", facts: { shared: { status: "present", value: 1 }, y: { status: "present", value: 3 } } }
  ]};
  assert.equal(discoverAbstractions([frame]).length, 2);
});

test("active information gain beats random and fixed order on the frozen benchmark", () => {
  const result = compareActiveExploration({ episodes: 64, budget: 3 });
  assert.equal(result.activeBeatsRandom, true);
  assert.equal(result.activeBeatsFixedOrder, true);
  assert.equal(result.sameCostBudgetApplied, true);
  assert.equal(result.learningMemoryUsedForObservedOutcomes, true);
  assert.ok(result.activeMeanKnowledgeGain > result.randomMeanKnowledgeGain);
});

test("temporal benchmark measures replay-noise abstention and state-drift limits", () => {
  const result = runTemporalEvidenceBenchmark();
  assert.equal(result.controls.duplicateReplayProtected, true);
  assert.equal(result.controls.rawMajorityErrorsCausedByDuplicateReplay, 8);
  assert.equal(result.controls.temporalMemoryAbstainsOnReplayConflict, true);
  assert.equal(result.controls.temporalMemoryAbstainsOnStateDrift, true);
  assert.equal(result.metrics.temporalMemory.falseConclusionRate, 0);
  assert.equal(result.metrics.frequencyMajorityRaw.falseConclusionRate > 0, true);
  assert.equal(result.metrics.frequencyMajorityDeduplicated.falseConclusionRate, 0);
});

test("adversarial suite protects replay, ordering and learner/evaluator boundary", () => {
  const result = runAdversarialScenarios();
  assert.equal(result.controls.duplicateReplayIdempotent, true);
  assert.equal(result.controls.alteredReplayRejected, true);
  assert.equal(result.controls.outOfOrderTemporalFramesRejected, true);
  assert.equal(result.controls.shuffledEvidenceOrderInvariant, true);
  assert.equal(result.controls.explicitAbsenceDistinctFromUnknown, true);
  assert.ok(result.scenarios.every(item => item.absenceDistinctFromUnknown));
  assert.equal(result.contradiction.state, "contested");
  assert.ok(result.scenarios.every(item => item.learnerInputContainsLatentId === false));
});

test("combined E7.9-E7.12 benchmark reports explicit acceptance gates", () => {
  const result = runE79ToE712Benchmark();
  assert.equal(result.gates.activeBeatsRandom, true);
  assert.equal(result.gates.activeBeatsFixedOrder, true);
  assert.equal(result.gates.replayControlsPass, true);
  assert.equal(result.gates.allHeldOutSeedsDiscoveredThreeFamilies, true);
  assert.equal(result.gates.noFalseMergeOrSplitPairs, true);
  assert.equal(result.gates.unseenEntityTransferPass, true);
  assert.equal(result.gates.replayNoiseAbstentionPass, true);
  assert.equal(result.gates.driftIsDetectedAsContestedNotResolved, true);
  assert.equal(result.gates.temporalFalseConclusionRateZero, true);
  assert.equal(result.benchmarkRedesign.heldOutSeeds.length, 8);
  assert.equal(result.benchmarkRedesign.learnerInputsExcludeHeldOutSeed, true);
  assert.equal(result.benchmarkRedesign.unseenEntityTransferAccuracy, 1);
  assert.ok(result.benchmarkRedesign.pairMetrics.truePositivePairs > 0);
});
