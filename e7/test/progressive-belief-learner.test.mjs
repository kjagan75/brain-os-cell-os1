import test from "node:test";
import assert from "node:assert/strict";
import { observeWorld } from "../src/observation-generator.mjs";
import { ProgressiveBeliefLearner } from "../src/progressive-belief-learner.mjs";

const world = () => ({
  entities: [
    { id: "latent-A", facts: { kind: "sensor", powered: true } },
    { id: "latent-B", facts: { kind: "actuator", powered: false } }
  ],
  relations: []
});

test("tracked partial observations progressively accumulate independent facts", () => {
  const learner = new ProgressiveBeliefLearner();
  const first = observeWorld(world(), { seed: 23, episodeId: "learn-1", tick: 0, hideRate: 0, tracking: true });
  const second = observeWorld(world(), { seed: 23, episodeId: "learn-1", tick: 1, hideRate: 0, tracking: true });
  const a = first.entities.find(entity => entity.facts.kind.value === "sensor");
  const aLater = second.entities.find(entity => entity.trackToken === a.trackToken);
  learner.observe(first);
  learner.observe(second);
  const subjectRef = `tracked:${a.trackToken}`;
  const belief = learner.belief(subjectRef, "powered");
  assert.equal(belief.state, "present");
  assert.equal(belief.hypotheses[0].value, true);
  assert.equal(belief.evidenceCount, 2);
  assert.notEqual(a.id, aLater.id);
});

test("without an explicit sensor track token the learner abstains from cross-frame identity", () => {
  const learner = new ProgressiveBeliefLearner();
  const first = observeWorld(world(), { seed: 29, episodeId: "untracked", tick: 0, hideRate: 0 });
  const second = observeWorld(world(), { seed: 29, episodeId: "untracked", tick: 1, hideRate: 0 });
  const a = first.entities[0];
  const b = second.entities[0];
  const firstResult = learner.observe(first);
  const secondResult = learner.observe(second);
  assert.notEqual(firstResult.subjects[0].subjectRef, secondResult.subjects[0].subjectRef);
  assert.equal(learner.summary().observationCount, 2);
  assert.equal(learner.summary().beliefs.length, 8);
  assert.notEqual(a.id, b.id);
});

test("contradictions across tracked frames remain contested", () => {
  const learner = new ProgressiveBeliefLearner();
  const first = {
    observationId: "tracked-1",
    entities: [{ id: "frame-a", trackToken: "track-x", facts: { powered: { status: "present", value: true } } }]
  };
  const second = {
    observationId: "tracked-2",
    entities: [{ id: "frame-b", trackToken: "track-x", facts: { powered: { status: "present", value: false } } }]
  };
  learner.observe(first);
  learner.observe(second);
  assert.equal(learner.belief("tracked:track-x", "powered").state, "contested");
});

test("replaying an entire frame is idempotent", () => {
  const learner = new ProgressiveBeliefLearner();
  const frame = {
    observationId: "frame-replay",
    entities: [{ id: "sensor-a", trackToken: "track-a", facts: { kind: { status: "present", value: "sensor" } } }]
  };
  assert.equal(learner.observe(frame).recorded, true);
  const replay = learner.observe(frame);
  assert.equal(replay.duplicateFrame, true);
  assert.equal(learner.summary().observationCount, 1);
  assert.equal(learner.belief("tracked:track-a", "kind").evidenceCount, 1);
});



test("intermittent disappearance does not erase previously observed beliefs", () => {
  const learner = new ProgressiveBeliefLearner();
  learner.observe({
    observationId: "visible-1",
    entities: [{ id: "frame-1", trackToken: "track-x", facts: { powered: { status: "present", value: true } } }]
  });
  learner.observe({ observationId: "gap-2", entities: [] });
  const duringGap = learner.belief("tracked:track-x", "powered");
  assert.equal(duringGap.state, "present");
  assert.equal(duringGap.evidenceCount, 1);
  learner.observe({
    observationId: "visible-3",
    entities: [{ id: "frame-3", trackToken: "track-x", facts: { powered: { status: "absent" } } }]
  });
  assert.equal(learner.belief("tracked:track-x", "powered").state, "contested");
});

test("delayed facts remain unknown until a later frame actually observes them", () => {
  const learner = new ProgressiveBeliefLearner();
  learner.observe({
    observationId: "early-frame",
    entities: [{ id: "frame-a", trackToken: "track-a", facts: { kind: { status: "present", value: "sensor" } } }]
  });
  assert.equal(learner.belief("tracked:track-a", "powered").state, "unknown");
  learner.observe({
    observationId: "late-frame",
    entities: [{ id: "frame-b", trackToken: "track-a", facts: { powered: { status: "present", value: true } } }]
  });
  assert.equal(learner.belief("tracked:track-a", "powered").state, "present");
});

test("malformed later entities cannot partially ingest an earlier entity", () => {
  const learner = new ProgressiveBeliefLearner();
  assert.throws(() => learner.observe({
    observationId: "atomic-frame",
    entities: [
      { id: "a", trackToken: "track-a", facts: { powered: { status: "present", value: true } } },
      { id: "b", trackToken: "track-a", facts: { kind: { status: "present", value: "sensor" } } }
    ]
  }), /track tokens must be unique/);
  assert.equal(learner.summary().observationCount, 0);
  assert.deepEqual(learner.summary().beliefs, []);
});

test("reusing an observation ID with altered content is rejected", () => {
  const learner = new ProgressiveBeliefLearner();
  learner.observe({
    observationId: "immutable-frame",
    entities: [{ id: "a", trackToken: "track-a", facts: { powered: { status: "present", value: true } } }]
  });
  assert.throws(() => learner.observe({
    observationId: "immutable-frame",
    entities: [{ id: "a", trackToken: "track-a", facts: { powered: { status: "present", value: false } } }]
  }), /cannot be reused with different frame content/);
  assert.equal(learner.belief("tracked:track-a", "powered").hypotheses[0].value, true);
});

test("invalid and duplicate tracking tokens fail closed", () => {
  const learner = new ProgressiveBeliefLearner();
  assert.throws(() => learner.observe({
    observationId: "bad",
    entities: [
      { id: "a", trackToken: "same", facts: {} },
      { id: "b", trackToken: "same", facts: {} }
    ]
  }), /track tokens must be unique/);
  assert.throws(() => learner.observe({
    observationId: "bad-fact",
    entities: [{ id: "a", trackToken: "t", facts: { x: { status: "unknown" } } }]
  }), /absent or present status/);
});
