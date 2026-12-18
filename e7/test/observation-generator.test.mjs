import test from "node:test";
import assert from "node:assert/strict";
import { observeWorld } from "../src/observation-generator.mjs";

const world = () => ({
  entities: [
    { id: "latent-A", facts: { kind: "sensor", powered: true, zone: "north" }, absentFacts: ["damaged"] },
    { id: "latent-B", facts: { kind: "actuator", powered: false, zone: "south" } }
  ],
  relations: [{ source: "latent-A", target: "latent-B", type: "controls" }]
});

test("observation generation is deterministic for the same seed and frame", () => {
  const first = observeWorld(world(), { seed: 17, tick: 2, mechanism: "mcar", hideRate: 0.4 });
  const second = observeWorld(world(), { seed: 17, tick: 2, mechanism: "mcar", hideRate: 0.4 });
  assert.deepEqual(first, second);
});

test("learner-visible frames contain no latent IDs, masks, seeds or evaluator labels", () => {
  const frame = observeWorld(world(), { mechanism: "mcar", hideRate: 0 });
  const serialized = JSON.stringify(frame);
  assert.doesNotMatch(serialized, /latent-A|latent-B|mask|seed|groundTruth|evaluator|worldId/);
  assert.match(frame.entities[0].id, /^frame-0-sensor-[0-9]+$/);
  assert.notEqual(frame.entities[0].id, "latent-A");
});

test("unknown facts are omitted while explicitly absent facts have a distinct status", () => {
  const frame = observeWorld(world(), { mechanism: "delayed", tick: 0, delayedFacts: { powered: 1 } });
  assert.equal(Object.hasOwn(frame.entities[0].facts, "powered"), false);
  assert.deepEqual(frame.entities[0].facts.damaged, { status: "absent" });
});

test("MAR masking depends on the declared observed context, not the target value", () => {
  const frame = observeWorld(world(), {
    mechanism: "mar", seed: 3, hideRate: 1, contextKey: "zone", contextValue: "north"
  });
  const north = frame.entities[0];
  const south = frame.entities[1];
  assert.deepEqual(north.facts.zone, { status: "present", value: "north" });
  assert.equal(Object.hasOwn(north.facts, "powered"), false);
  assert.deepEqual(south.facts.powered, { status: "present", value: false });
});

test("MNAR masking can hide a selected value without exposing the mask to the learner", () => {
  const frame = observeWorld(world(), {
    mechanism: "mnar", seed: 5, hideRate: 1, mnarKey: "powered", mnarValue: true
  });
  assert.equal(Object.hasOwn(frame.entities[0].facts, "powered"), false);
  assert.deepEqual(frame.entities[1].facts.powered, { status: "present", value: false });
});

test("delayed facts become visible only at and after their declared tick", () => {
  const early = observeWorld(world(), { mechanism: "delayed", tick: 1, delayedFacts: { powered: 3 } });
  const later = observeWorld(world(), { mechanism: "delayed", tick: 3, delayedFacts: { powered: 3 } });
  assert.equal(Object.hasOwn(early.entities[0].facts, "powered"), false);
  assert.deepEqual(later.entities[0].facts.powered, { status: "present", value: true });
});

test("intermittent disappearance is represented by omission, not explicit destruction", () => {
  const frame = observeWorld(world(), {
    mechanism: "intermittent", seed: 9, entityVisibility: 0, relationVisibility: 0
  });
  assert.deepEqual(frame.entities, []);
  assert.deepEqual(frame.relations, []);
});

test("visible relations are remapped to frame-local observation IDs only", () => {
  const frame = observeWorld(world(), { mechanism: "mcar", hideRate: 0 });
  assert.equal(frame.relations.length, 1);
  assert.equal(frame.relations[0].source, frame.entities[0].id);
  assert.equal(frame.relations[0].target, frame.entities[1].id);
  assert.doesNotMatch(JSON.stringify(frame.relations), /latent-A|latent-B/);
});



test("partial-observation masks vary across frames while tracked entities retain sensor tokens", () => {
  const latent = {
    entities: [
      { id: "x", facts: { a: 1, b: 2, c: 3 } },
      { id: "y", facts: { a: 1, b: 2, c: 3 } }
    ],
    relations: []
  };
  const first = observeWorld(latent, { seed: 1, episodeId: "mask-vary", tick: 0, mechanism: "mcar", hideRate: 0.5, tracking: true });
  const second = observeWorld(latent, { seed: 1, episodeId: "mask-vary", tick: 1, mechanism: "mcar", hideRate: 0.5, tracking: true });
  assert.notDeepEqual(first.entities.map(entity => Object.keys(entity.facts).sort()), second.entities.map(entity => Object.keys(entity.facts).sort()));
  assert.deepEqual(first.entities.map(entity => entity.trackToken).sort(), second.entities.map(entity => entity.trackToken).sort());
});

test("sensor labels are frame-scoped and do not preserve latent entity ordering", () => {
  const first = observeWorld(world(), { seed: 41, tick: 0, mechanism: "mcar", hideRate: 0 });
  const second = observeWorld(world(), { seed: 41, tick: 1, mechanism: "mcar", hideRate: 0 });
  assert.notDeepEqual(first.entities.map(entity => entity.id), second.entities.map(entity => entity.id));
  assert.ok(first.entities.every(entity => !/entity-[0-9]+$/.test(entity.id)));
});




test("persistent sensor tracking is opt-in, opaque and stable only within its episode", () => {
  const hidden = observeWorld(world(), { seed: 19, episodeId: "ep-track", tick: 0, hideRate: 0 });
  assert.equal(Object.hasOwn(hidden.entities[0], "trackToken"), false);
  const first = observeWorld(world(), { seed: 19, episodeId: "ep-track", tick: 0, hideRate: 0, tracking: true });
  const second = observeWorld(world(), { seed: 19, episodeId: "ep-track", tick: 1, hideRate: 0, tracking: true });
  const firstByToken = new Map(first.entities.map(entity => [entity.trackToken, entity]));
  const secondByToken = new Map(second.entities.map(entity => [entity.trackToken, entity]));
  assert.deepEqual([...firstByToken.keys()].sort(), [...secondByToken.keys()].sort());
  assert.ok([...firstByToken.keys()].every(token => token.startsWith("sensor-track-")));
  assert.ok([...firstByToken.values()].every(entity => !["latent-A", "latent-B"].includes(entity.trackToken)));
  assert.ok([...secondByToken.values()].every(entity => !/frame-[0-9]+-sensor-[0-9]+/.test(entity.trackToken)));
});

test("observation generation never mutates evaluator-owned latent truth", () => {
  const latent = world();
  const before = structuredClone(latent);
  observeWorld(latent, { seed: 77, tick: 4, mechanism: "mcar", hideRate: 0.8 });
  assert.deepEqual(latent, before);
});

test("contradictory observations are emitted as observations, not evaluator annotations", () => {
  const frame = observeWorld(world(), {
    seed: 11, mechanism: "contradictory", contradictionRate: 1
  });
  const first = frame.entities.find(entity => entity.facts.powered);
  assert.deepEqual(first.facts.powered, { status: "present", value: false });
  assert.doesNotMatch(JSON.stringify(frame), /contradictionRate|latent-A|latent-B/);
});

test("observation provenance is unique across caller-declared episodes", () => {
  const first = observeWorld(world(), { episodeId: "episode-alpha", tick: 0, hideRate: 0 });
  const second = observeWorld(world(), { episodeId: "episode-beta", tick: 0, hideRate: 0 });
  assert.notEqual(first.observationId, second.observationId);
  assert.throws(() => observeWorld(world(), { episodeId: "" }), /episodeId must be/);
});

test("invalid worlds and observation rates fail closed", () => {
  assert.throws(() => observeWorld({ entities: [], relations: [{ source: "x", target: "y", type: "r" }] }), /relations must reference/);
  assert.throws(() => observeWorld(world(), { hideRate: 1.2 }), /hideRate must be/);
});
