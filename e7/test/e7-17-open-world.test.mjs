import test from "node:test";
import assert from "node:assert/strict";
import { runE717Benchmark, discoverAttributePrototypes, classifyAgainstAttributePrototypes } from "../src/e7-17-open-world.mjs";

test("E7.17 uses disjoint train, validation and test worlds and excludes evaluator labels", () => {
  const result = runE717Benchmark();
  assert.equal(result.split.trainingWorlds.length, 4);
  assert.equal(result.split.validationWorlds.length, 4);
  assert.equal(result.split.testWorlds.length, 4);
  assert.equal(result.split.trainingEntities, 72);
  assert.equal(result.split.validationEntities, 72);
  assert.equal(result.split.testEntities, 72);
  assert.equal(result.split.disjointWorlds, true);
  assert.equal(result.split.disjointEntities, true);
  assert.deepEqual(result.learnerInputContract, {
    evaluatorLabelsExcluded: true,
    worldSeedsAndSplitLabelsExcluded: true,
    heldOutFeatureKeysIntroduced: true,
    opaqueTrackingTokens: true,
    evidenceAggregatedAcrossViews: true,
    contradictoryFactsExcludedFromStableProfiles: true
  });
});

test("E7.17 prototype transfer improves on exact signatures while abstaining on uninformative entities", () => {
  const result = runE717Benchmark();
  assert.equal(result.prototypeTransfer.falsePositive, 0);
  assert.equal(result.prototypeTransfer.precision, 1);
  assert.ok(result.prototypeTransfer.f1 > result.exactSignatureBaseline.f1);
  assert.equal(result.exactSignatureBaseline.f1, 0);
  assert.equal(result.exactSignatureBaseline.precision, null);
  assert.equal(result.uninformativeHeldOutEntities.expected, 4);
  assert.equal(result.uninformativeHeldOutEntities.abstained, 4);
  assert.equal(result.gates.prototypeTransferBeatsExactSignature, true);
  assert.equal(result.gates.noFalseMergeOnAssignedPairs, true);
  assert.equal(result.gates.uninformativeEvidenceAbstained, true);
  assert.equal(result.validationTransfer.f1, 1);
  assert.equal(result.perTestWorld.length, 4);
  assert.ok(result.perTestWorld.every(world =>
    world.entities === 18 && world.prototypeTransfer.precision === 1 &&
    world.prototypeTransfer.falsePositive === 0 && world.exactSignatureBaseline.coverage === 0));
});

test("E7.17 prototype learning deduplicates repeated views and excludes contested evidence", () => {
  const frames = [
    { episodeId: "train", observationId: "one", entities: [
      { id: "a1", trackToken: "a", facts: {
        markerA: { status: "present", value: "A" },
        markerB: { status: "present", value: "B" },
        common: { status: "present", value: "shared" }
      }},
      { id: "b1", trackToken: "b", facts: {
        markerA: { status: "present", value: "A" },
        markerB: { status: "present", value: "B" },
        common: { status: "present", value: "shared" }
      }}
    ]},
    { episodeId: "train", observationId: "two", entities: [
      { id: "a2", trackToken: "a", facts: {
        markerA: { status: "present", value: "conflict" }
      }},
      { id: "b2", trackToken: "b", facts: {
        markerA: { status: "present", value: "A" }
      }}
    ]}
  ];
  const prototypes = discoverAttributePrototypes(frames);
  assert.equal(prototypes.length, 1);
  assert.equal(prototypes[0].support, 2);
  assert.equal(Object.hasOwn(prototypes[0].facts, "markerA"), false);
  assert.equal(prototypes[0].facts.markerB, 'present:"B"');
});

test("E7.17 classification abstains when no distinctive prototype evidence is present", () => {
  const training = [{ episodeId: "train", observationId: "t", entities: [
    { id: "a", trackToken: "a", facts: {
      markerA: { status: "present", value: "A" },
      markerB: { status: "present", value: "B" },
      common: { status: "present", value: "shared" }
    }},
    { id: "b", trackToken: "b", facts: {
      markerA: { status: "present", value: "A" },
      markerB: { status: "present", value: "B" },
      common: { status: "present", value: "shared" }
    }}
  ]}];
  const target = [{ episodeId: "test", observationId: "x", entities: [
    { id: "x", trackToken: "x", facts: { common: { status: "present", value: "shared" } } }
  ]}];
  const result = classifyAgainstAttributePrototypes(training, target);
  assert.equal(result.predictions.length, 1);
  assert.equal(result.predictions[0].abstained, true);
  assert.equal(result.predictions[0].patternId, null);
});

test("E7.17 rejects malformed evidence and invalid prototype thresholds", () => {
  assert.throws(() => discoverAttributePrototypes([{ observationId: "x", entities: [
    { id: "a", facts: { invalid: { status: "unknown", value: "leak" } } }
  ]}]), /unknown facts cannot carry a value/);
  assert.throws(() => discoverAttributePrototypes([], { minSharedFeatures: 0 }), /thresholds are invalid/);
});


test("E7.17 replayed observations are idempotent and altered replays fail closed", () => {
  const frame = { episodeId: "replay", observationId: "observation-1", entities: [
    { id: "a", trackToken: "a", facts: {
      markerA: { status: "present", value: "A" },
      markerB: { status: "present", value: "B" }
    }},
    { id: "b", trackToken: "b", facts: {
      markerA: { status: "present", value: "A" },
      markerB: { status: "present", value: "B" }
    }}
  ]};
  const once = discoverAttributePrototypes([frame]);
  const replayed = discoverAttributePrototypes([frame, structuredClone(frame)]);
  assert.deepEqual(replayed, once);
  const altered = structuredClone(frame);
  altered.entities[0].facts.markerA.value = "changed";
  assert.throws(() => discoverAttributePrototypes([frame, altered]), /altered observation replay rejected/);
});


test("E7.17 prototype discovery is invariant to input frame permutation", () => {
  const frames = [
    { episodeId: "world", observationId: "z", entities: [
      { id: "c", trackToken: "c", facts: {
        kind: { status: "present", value: "c" },
        shape: { status: "present", value: "round" }
      }}
    ]},
    { episodeId: "world", observationId: "a", entities: [
      { id: "a", trackToken: "a", facts: {
        kind: { status: "present", value: "a" },
        shape: { status: "present", value: "round" }
      }}
    ]},
    { episodeId: "world", observationId: "b", entities: [
      { id: "b", trackToken: "b", facts: {
        kind: { status: "present", value: "b" },
        shape: { status: "present", value: "square" }
      }}
    ]}
  ];
  assert.deepEqual(discoverAttributePrototypes(frames), discoverAttributePrototypes([...frames].reverse()));
});
