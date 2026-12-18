import test from "node:test";
import assert from "node:assert/strict";
import { OpenWorldLearner } from "../src/open-world-learner.mjs";

const snapshot = (suffix, featureToken = "f-x", relationToken = "r-q") => ({
  observationId: "observation-" + suffix,
  entities: [
    { id: `a-${suffix}`, features: { [featureToken]: "v1", "f-y": true } },
    { id: `b-${suffix}`, features: { [featureToken]: "v2", "f-y": true } }
  ],
  relations: [{ source: `a-${suffix}`, target: `b-${suffix}`, type: relationToken }]
});

test("discovers recurring structural families without supplied class labels", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe(snapshot("one"));
  const result = learner.observe(snapshot("two"));
  assert.equal(result.families.length, 2);
  assert.equal(Object.keys(result.assignments).length, 2);
  assert.ok(result.families.every(family => family.mature));
  assert.equal(result.relationPatterns.length, 1);
  assert.equal(result.relationPatterns[0].mature, true);
});

test("transfers structural abstractions to unseen identities", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe(snapshot("train-a"));
  const result = learner.observe(snapshot("heldout-b"));
  assert.deepEqual(result.observedEntityIds, ["a-heldout-b", "b-heldout-b"]);
  assert.equal(result.families.length, 2);
  assert.ok(result.families.every(family => family.support === 2));
});

test("accepts new feature and relation tokens without a fixed vocabulary", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe(snapshot("one"));
  const changedVocabulary = snapshot("two", "opaque-feature-91", "opaque-relation-72");
  for (const entity of changedVocabulary.entities) entity.features["f-x"] = "known-cue";
  const result = learner.observe(changedVocabulary);
  assert.ok(result.novelty.some(item => item.kind === "new-feature-token"));
  assert.ok(result.novelty.some(item => item.kind === "new-relation-token"));
  assert.ok(result.relationPatterns.some(item => item.observedTypeTokens.includes("opaque-relation-72")));
  assert.equal(result.relationPatterns[0].support, 2);
  assert.equal(result.relationPatterns[0].mature, true);
});

test("records feature regularities and observed alternatives rather than forcing one value", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe({ observationId: "red-frame", entities: [{ id: "x1", features: { "token-1": "red", "z-context": true } }], relations: [] });
  const result = learner.observe({ observationId: "blue-frame", entities: [{ id: "x2", features: { "token-1": "blue", "z-context": true } }], relations: [] });
  const family = result.families[0];
  assert.equal(family.featureRegularities[0].support, 2);
  assert.equal(family.featureRegularities[0].observedValues.length, 2);
  assert.deepEqual(family.featureRegularities[0].observedValues.map(item => item.value).sort(), ["blue", "red"]);
});

test("does not claim semantic interpretation or causality", () => {
  const learner = new OpenWorldLearner();
  const result = learner.observe(snapshot("one"));
  assert.match(result.epistemicNote, /do not establish human semantics or causality/);
});

test("rejects malformed observations and dangling relations", () => {
  const learner = new OpenWorldLearner();
  assert.throws(() => learner.observe({ entities: [], relations: "not-an-array" }), /arrays/);
  assert.throws(() => learner.observe({ entities: [{ id: "x", features: {} }], relations: [{ source: "x", target: "missing", type: "r" }] }), /endpoints/);
  assert.throws(() => learner.observe({ entities: [{ id: "x", features: { a: {} } }], relations: [] }), /scalar/);
});

test("repeated observations are deterministic", () => {
  const run = () => {
    const learner = new OpenWorldLearner({ minimumSupport: 2 });
    learner.observe(snapshot("a")); return learner.observe(snapshot("b"));
  };
  assert.deepEqual(run(), run());
});


test("does not merge distinct same-shape entities without shared feature evidence", () => {
  const learner = new OpenWorldLearner();
  learner.observe({ observationId: "first-frame", entities: [{ id: "first", features: { "opaque-a": 1, "opaque-b": 2 } }], relations: [] });
  const result = learner.observe({ observationId: "second-frame", entities: [{ id: "second", features: { "opaque-x": 1, "opaque-y": 2 } }], relations: [] });
  assert.equal(result.families.length, 2);
  assert.ok(result.families.every(family => family.support === 1));
});

test("entities in one observation do not create independent family support", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const result = learner.observe(snapshot("single-observation"));
  assert.equal(result.families.length, 2);
  assert.ok(result.families.every(family => family.entityCount === 1));
  assert.ok(result.families.every(family => family.independentObservationSupport === 1));
  assert.ok(result.families.every(family => family.mature === false));
});

test("duplicate relation edges in one observation do not mature a relation hypothesis", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const one = snapshot("duplicate-edge");
  one.relations = [
    { source: "a-duplicate-edge", target: "b-duplicate-edge", type: "r-q" },
    { source: "a-duplicate-edge", target: "b-duplicate-edge", type: "r-q" },
    { source: "a-duplicate-edge", target: "b-duplicate-edge", type: "r-other" }
  ];
  const result = learner.observe(one);
  assert.equal(result.relationPatterns.length, 1);
  assert.equal(result.relationPatterns[0].edgeCount, 3);
  assert.equal(result.relationPatterns[0].independentObservationSupport, 1);
  assert.equal(result.relationPatterns[0].mature, false);
});

test("reused observation IDs cannot inflate independent evidence", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe({ ...snapshot("same-a"), observationId: "world-frame-1" });
  const result = learner.observe({ ...snapshot("same-b"), observationId: "world-frame-1" });
  assert.ok(result.families.every(family => family.independentObservationSupport === 1));
  assert.ok(result.families.every(family => family.mature === false));
  assert.equal(result.relationPatterns[0].independentObservationSupport, 1);
  assert.equal(result.relationPatterns[0].mature, false);
});

test("distinct observation IDs mature recurring families and relations", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe({ ...snapshot("distinct-a"), observationId: "frame-a" });
  const result = learner.observe({ ...snapshot("distinct-b"), observationId: "frame-b" });
  assert.ok(result.families.every(family => family.mature));
  assert.equal(result.relationPatterns[0].mature, true);
  assert.equal(result.relationPatterns[0].independentObservationSupport, 2);
});



test("new feature tokens are recorded without erasing a match on two known cues", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe({ observationId: "known-cues", entities: [{ id: "known-entity", features: { "feature-a": 1, "feature-b": 2 } }], relations: [] });
  const result = learner.observe({ observationId: "extended-cues", entities: [{ id: "extended-entity", features: { "feature-a": 3, "feature-b": 4, "feature-new": 5 } }], relations: [] });
  assert.equal(result.assignmentDiagnostics["extended-entity"].decision, "matched-existing");
  assert.ok(result.novelty.some(item => item.kind === "new-feature-token" && item.token === "feature-new"));
});

test("single-feature abstention creates a separate candidate even when similarity is high", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe({ observationId: "single-feature-a", entities: [{ id: "single-a", features: { "shared-token": "red" } }], relations: [] });
  const result = learner.observe({ observationId: "single-feature-b", entities: [{ id: "single-b", features: { "shared-token": "blue" } }], relations: [] });
  assert.equal(result.families.length, 2);
  assert.notEqual(result.assignments["single-a"], result.assignments["single-b"]);
  assert.equal(result.assignmentDiagnostics["single-b"].abstentionReason, "insufficient-distinctive-feature-evidence");
});

test("partial feature evidence creates a separate uncertain candidate rather than a false mature merge", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe({ observationId: "complete-frame", entities: [{ id: "complete-1", features: { "feature-a": 1, "feature-b": 2 } }], relations: [] });
  const result = learner.observe({ observationId: "partial-frame", entities: [{ id: "partial-2", features: { "feature-a": 3 } }], relations: [] });
  assert.equal(result.families.length, 2);
  assert.ok(result.families.every(family => family.mature === false));
});

test("feature regularity and value support expose independent observations separately from entity counts", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const first = { observationId: "same-frame", entities: [
    { id: "same-a", features: { "feature-x": "red", "z-context": true } },
    { id: "same-b", features: { "feature-x": "red", "z-context": true } }
  ], relations: [] };
  learner.observe(first);
  const result = learner.observe({ ...first, entities: [
    { id: "same-c", features: { "feature-x": "red", "z-context": true } },
    { id: "same-d", features: { "feature-x": "red", "z-context": true } }
  ] });
  const regularity = result.families[0].featureRegularities[0];
  assert.equal(regularity.support, 4);
  assert.equal(regularity.independentObservationSupport, 1);
  assert.equal(regularity.observedValues[0].support, 4);
  assert.equal(regularity.observedValues[0].independentObservationSupport, 1);
});

test("novel feature tokens do not change another entity's matching cues within the same observation", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  learner.observe(snapshot("one"));
  const changedVocabulary = snapshot("two", "opaque-feature-91", "opaque-relation-72");
  for (const entity of changedVocabulary.entities) entity.features["f-x"] = "known-cue";
  const result = learner.observe(changedVocabulary);
  assert.equal(result.relationPatterns.length, 1);
  assert.equal(result.relationPatterns[0].support, 2);
  assert.equal(result.relationPatterns[0].mature, true);
});

test("novel feature cues are promoted only after distinct-observation support", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2, similarityThreshold: 0.7 });
  const base = { entities: [{ id: "base", features: { "known-a": 1, "known-b": 2 } }], relations: [] };
  learner.observe({ ...base, observationId: "base-frame" });
  const first = learner.observe({
    observationId: "novel-frame-one",
    entities: [{ id: "novel-one", features: { "known-a": 1, "known-b": 2, "new-cue": 3 } }],
    relations: []
  });
  assert.equal(first.assignmentDiagnostics["novel-one"].decision, "matched-existing");
  assert.equal(first.families[0].prototypeVariantCount, 1);
  const second = learner.observe({
    observationId: "novel-frame-two",
    entities: [{ id: "novel-two", features: { "known-a": 1, "known-b": 2, "new-cue": 3 } }],
    relations: []
  });
  assert.equal(second.assignmentDiagnostics["novel-two"].decision, "matched-existing");
  assert.equal(second.families[0].prototypeVariantCount, 2);
});

test("requires explicit provenance instead of inventing independent evidence IDs", () => {
  const learner = new OpenWorldLearner({ minimumSupport: 2 });
  assert.throws(() => learner.observe({ entities: [{ id: "x", features: { f: 1 } }], relations: [] }), /observationId is required/);
});
