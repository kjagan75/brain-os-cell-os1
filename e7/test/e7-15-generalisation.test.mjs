import test from "node:test";
import assert from "node:assert/strict";
import {
  discoverNovelAttributePatterns, discoverRelationPatterns, runE715Benchmark, compareDependentExploration, runTemporalStateTransitionBenchmark
} from "../src/e7-15-generalisation.mjs";

test("open-vocabulary attribute induction discovers recurring unseen feature signatures", () => {
  const frames = [{ episodeId: "heldout", observationId: "frame", entities: [
    { id: "a", trackToken: "a", facts: {
      thermalResponse: { status: "present", value: "fast" },
      resonanceClass: { status: "present", value: "low" }
    }},
    { id: "b", trackToken: "b", facts: {
      thermalResponse: { status: "present", value: "fast" },
      resonanceClass: { status: "present", value: "low" }
    }},
    { id: "c", trackToken: "c", facts: {
      thermalResponse: { status: "present", value: "slow" },
      resonanceClass: { status: "present", value: "high" }
    }}
  ]}];
  const result = discoverNovelAttributePatterns(frames);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(item => item.support).sort(), [1, 2]);
  assert.ok(result.every(item => item.signature.some(([key]) => key === "thermalResponse")));
});

test("relation induction builds graph edges and separates relation patterns", () => {
  const frames = [{ episodeId: "graph", observationId: "f1",
    entities: [
      { id: "a", trackToken: "a", facts: {} },
      { id: "b", trackToken: "b", facts: {} },
      { id: "c", trackToken: "c", facts: {} }
    ],
    relations: [
      { source: "a", target: "b", type: "depends-on" },
      { source: "b", target: "c", type: "contains" }
    ]
  }];
  const graph = discoverRelationPatterns(frames);
  assert.equal(graph.edges.length, 2);
  assert.deepEqual(graph.edges.map(edge => edge.type).sort(), ["contains", "depends-on"]);
  assert.equal(graph.patterns.length, 3);
});

test("relation evidence conflicts remain contested rather than last-write-wins", () => {
  const frames = [
    { episodeId: "g", observationId: "f1", entities: [
      { id: "a", trackToken: "a", facts: {} }, { id: "b", trackToken: "b", facts: {} }
    ], relations: [{ source: "a", target: "b", type: "connected", status: "present" }] },
    { episodeId: "g", observationId: "f2", entities: [
      { id: "a", trackToken: "a", facts: {} }, { id: "b", trackToken: "b", facts: {} }
    ], relations: [{ source: "a", target: "b", type: "connected", status: "absent" }] }
  ];
  const graph = discoverRelationPatterns(frames);
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].state, "contested");
});

test("E7.15 benchmark exposes gates and explicit limits", () => {
  const result = runE715Benchmark();
  assert.equal(result.worlds, 8);
  assert.equal(result.attributePairCoverage, 1);
  assert.equal(result.gates.novelAttributesDiscovered, true);
  assert.equal(result.gates.relationTypesDiscovered, true);
  assert.equal(result.gates.noContestedEdges, true);
  assert.equal(result.gates.multiWorldSyntheticCasesEvaluated, true);
  assert.equal(result.baselineComparison.sameEvaluationEntities, true);
  assert.match(result.baselineComparison.note, /not a held-out train\/test comparison/);
  assert.ok(result.limitations.some(item => item.includes("pooled eight-world comparison is not a train/test experiment")));
  assert.equal(result.heldOutWorldTransfer.trainingWorlds.length, 4);
  assert.equal(result.heldOutWorldTransfer.heldOutWorlds.length, 4);
  assert.equal(result.heldOutWorldTransfer.trainingEntityCount, 24);
  assert.equal(result.heldOutWorldTransfer.heldOutEntityCount, 24);
  assert.equal(result.heldOutWorldTransfer.disjointWorlds, true);
  assert.equal(result.heldOutWorldTransfer.allHeldOutSignaturesSeenInTraining, true);
  assert.equal(result.heldOutWorldTransfer.e7FrozenPatternTransfer.f1, 1);
  assert.equal(result.heldOutWorldTransfer.exactSignatureFrozenBaseline.f1, 1);
  assert.equal(result.gates.disjointWorldTransferEvaluated, true);
  assert.equal(result.gates.heldOutTransferBeatsExactSignature, false);
  assert.equal(result.baselineComparison.oracleUpperBound.f1, 1);
  assert.equal(result.baselineComparison.e7OpenVocabularyInduction.f1, 1);
  assert.equal(result.baselineComparison.exactKeyValueSignatureBaseline.f1, 1);
  assert.equal(result.baselineComparison.exactKeyValueSignatureBaseline.f1, result.baselineComparison.e7OpenVocabularyInduction.f1);
  assert.ok(result.baselineComparison.e5OpenWorldLearner.f1 < result.baselineComparison.e7OpenVocabularyInduction.f1);
  assert.equal(result.gates.dependentExplorationBeatsRandom, true);
  assert.equal(result.gates.dependentExplorationBeatsFixedOrder, true);
  assert.equal(result.gates.temporalStateTransitionsPass, true);
  assert.equal(result.temporalStateTransitions.currentStateResolutionRate, 1);
  assert.ok(result.baselineComparison.e5OpenWorldLearner.actualPairs > 0);
  assert.equal(result.relationEdgeCount > 0, true);
});

test("dependent active exploration selects the branch-specific informative query", () => {
  const result = compareDependentExploration();
  assert.equal(result.branchCount, 8);
  assert.equal(result.sameObservationBudget, true);
  assert.equal(result.contextInformationGain, 3);
  assert.equal(result.activeMeanInformationGain, 4);
  assert.equal(result.randomTrialsPerBranch, 128);
  assert.equal(result.randomPolicy, "seeded independent candidate sampling");
  assert.ok(result.randomMeanInformationGain > 3 && result.randomMeanInformationGain < 3.25);
  assert.equal(result.fixedOrderMeanInformationGain, 3.125);
  assert.equal(result.activeBeatsRandom, true);
  assert.equal(result.activeBeatsFixedOrder, true);
});

test("temporal state transition benchmark resolves only explicit authoritative changes", () => {
  const result = runTemporalStateTransitionBenchmark();
  assert.equal(result.seeds.length, 8);
  assert.equal(result.historyPreservationRate, 1);
  assert.equal(result.currentStateResolutionRate, 1);
  assert.equal(result.provenanceRetentionRate, 1);
  assert.equal(result.gatePassed, true);
});


test("relation induction rejects unknown or malformed relation status instead of treating it as present", () => {
  const frame = {
    episodeId: "strict-relations", observationId: "bad-status",
    entities: [
      { id: "a", trackToken: "a", facts: {} },
      { id: "b", trackToken: "b", facts: {} }
    ],
    relations: [{ source: "a", target: "b", type: "connected", status: "unknown" }]
  };
  assert.throws(() => discoverRelationPatterns([frame]), /optional present\/absent status/);
  assert.throws(() => discoverRelationPatterns([{ ...frame, relations: "not-an-array" }]), /relations must be an array/);
});

test("attribute induction rejects malformed facts and keeps explicit unknown out of signatures", () => {
  const frame = { episodeId: "strict-attributes", observationId: "facts", entities: [
    { id: "a", trackToken: "a", facts: { hidden: { status: "unknown" }, visible: { status: "present", value: "x" } } },
    { id: "b", trackToken: "b", facts: { visible: { status: "present", value: "x" } } }
  ] };
  const patterns = discoverNovelAttributePatterns([frame]);
  assert.equal(patterns.length, 1);
  assert.deepEqual(patterns[0].signature, [["visible", 'present:"x"']]);
  assert.throws(() => discoverNovelAttributePatterns([{
    ...frame, entities: [{ id: "c", trackToken: "c", facts: { broken: { status: "present" } } }]
  }]), /scalar value/);
  assert.throws(() => discoverNovelAttributePatterns([{
    ...frame, entities: [
      { id: "c", trackToken: "same", facts: { visible: { status: "present", value: "x" } } },
      { id: "d", trackToken: "same", facts: { visible: { status: "present", value: "x" } } }
    ]
  }]), /track tokens must be unique/);
  assert.throws(() => discoverNovelAttributePatterns([{
    ...frame, entities: [{ id: "e", trackToken: "e", facts: { hidden: { status: "unknown", value: "leaked" } } }]
  }]), /unknown attribute facts cannot carry a value/);
});


test("relation induction resolves frame-local observation IDs as well as opaque tracking tokens", () => {
  const frame = {
    episodeId: "frame-local-relations", observationId: "frame-1",
    entities: [
      { id: "local-a", trackToken: "track-a", facts: {} },
      { id: "local-b", trackToken: "track-b", facts: {} }
    ],
    relations: [{ source: "local-a", target: "local-b", type: "connected", status: "present" }]
  };
  const graph = discoverRelationPatterns([frame]);
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].state, "present");
});
