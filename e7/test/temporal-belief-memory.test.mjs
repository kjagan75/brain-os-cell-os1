import test from "node:test";
import assert from "node:assert/strict";
import { TemporalBeliefMemory } from "../src/temporal-belief-memory.mjs";

const frame = (observationId, entities) => ({ observationId, entities });

test("intermittent disappearance ages a belief but never deletes it or implies absence", () => {
  const memory = new TemporalBeliefMemory({ staleAfterTicks: 2 });
  memory.observe(frame("seen-0", [{ id: "local-0", trackToken: "track-a", facts: {
    powered: { status: "present", value: true }
  }}]), { episodeId: "ep", tick: 0 });
  memory.observe(frame("gap-1", []), { episodeId: "ep", tick: 1 });
  memory.observe(frame("gap-2", []), { episodeId: "ep", tick: 2 });
  const duringGap = memory.belief("tracked:track-a", "powered", { episodeId: "ep", tick: 2 });
  assert.equal(duringGap.state, "present");
  assert.equal(duringGap.freshness, "fresh");
  memory.observe(frame("gap-4", []), { episodeId: "ep", tick: 4 });
  const stale = memory.belief("tracked:track-a", "powered", { episodeId: "ep", tick: 4 });
  assert.equal(stale.state, "present");
  assert.equal(stale.freshness, "stale");
  assert.equal(stale.ageTicks, 4);
});

test("reappearing tracked entity refreshes freshness without erasing old provenance", () => {
  const memory = new TemporalBeliefMemory({ staleAfterTicks: 1 });
  memory.observe(frame("seen-0", [{ id: "a", trackToken: "track-a", facts: {
    colour: { status: "present", value: "blue" }
  }}]), { episodeId: "ep", tick: 0 });
  memory.observe(frame("gap-3", []), { episodeId: "ep", tick: 3 });
  assert.equal(memory.belief("tracked:track-a", "colour", { episodeId: "ep", tick: 3 }).freshness, "stale");
  memory.observe(frame("return-4", [{ id: "b", trackToken: "track-a", facts: {
    colour: { status: "present", value: "blue" }
  }}]), { episodeId: "ep", tick: 4 });
  const returned = memory.belief("tracked:track-a", "colour", { episodeId: "ep", tick: 4 });
  assert.equal(returned.freshness, "fresh");
  assert.equal(returned.evidenceCount, 2);
  assert.deepEqual(returned.observationRefs, ["ep::return-4", "ep::seen-0"]);
});

test("delayed facts stay unknown until observed and receive their own freshness clock", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("early", [{ id: "a", trackToken: "track-a", facts: {
    kind: { status: "present", value: "sensor" }
  }}]), { episodeId: "ep", tick: 0 });
  assert.equal(memory.belief("tracked:track-a", "voltage", { episodeId: "ep", tick: 4 }).state, "unknown");
  const unseen = memory.belief("tracked:track-a", "voltage", { episodeId: "ep", tick: 4 });
  assert.equal(unseen.freshness, "unseen");
  memory.observe(frame("late", [{ id: "b", trackToken: "track-a", facts: {
    voltage: { status: "present", value: 12 }
  }}]), { episodeId: "ep", tick: 5 });
  const observed = memory.belief("tracked:track-a", "voltage", { episodeId: "ep", tick: 5 });
  assert.equal(observed.state, "present");
  assert.equal(observed.lastObservedTick, 5);
  assert.equal(observed.freshness, "fresh");
});

test("contradictory return evidence remains contested rather than last-write-wins", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("first", [{ id: "a", trackToken: "track-a", facts: {
    status: { status: "present", value: "active" }
  }}]), { episodeId: "ep", tick: 0 });
  memory.observe(frame("return", [{ id: "b", trackToken: "track-a", facts: {
    status: { status: "present", value: "inactive" }
  }}]), { episodeId: "ep", tick: 8 });
  const belief = memory.belief("tracked:track-a", "status", { episodeId: "ep", tick: 8 });
  assert.equal(belief.state, "contested");
  assert.equal(belief.hypotheses.length, 2);
});

test("episode clocks are isolated and ticks cannot move backwards", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("ep-a-2", []), { episodeId: "a", tick: 2 });
  memory.observe(frame("ep-b-0", []), { episodeId: "b", tick: 0 });
  assert.throws(() => memory.observe(frame("ep-a-1", []), { episodeId: "a", tick: 1 }), /monotonic/);
});

test("frame replay is idempotent and altered temporal replay is rejected", () => {
  const memory = new TemporalBeliefMemory();
  const f = frame("replay", [{ id: "a", trackToken: "track-a", facts: {
    x: { status: "present", value: 1 }
  }}]);
  assert.equal(memory.observe(f, { episodeId: "ep", tick: 0 }).recorded, true);
  assert.equal(memory.observe(f, { episodeId: "ep", tick: 0 }).duplicateFrame, true);
  assert.throws(() => memory.observe(f, { episodeId: "ep", tick: 1 }), /different temporal frame/);
  assert.equal(memory.summary().observationCount, 1);
});

test("reused upstream tracking tokens cannot leak evidence across episodes", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("same-observation", [{ id: "a", trackToken: "reused", facts: {
    state: { status: "present", value: "A" }
  }}]), { episodeId: "episode-a", tick: 0 });
  memory.observe(frame("same-observation", [{ id: "b", trackToken: "reused", facts: {
    state: { status: "present", value: "B" }
  }}]), { episodeId: "episode-b", tick: 0 });
  assert.equal(memory.belief("tracked:reused", "state", { episodeId: "episode-a", tick: 0 }).hypotheses[0].value, "A");
  assert.equal(memory.belief("tracked:reused", "state", { episodeId: "episode-b", tick: 0 }).hypotheses[0].value, "B");
});

test("frame and temporal context ticks must agree when the frame declares a tick", () => {
  const memory = new TemporalBeliefMemory();
  assert.throws(() => memory.observe({
    observationId: "tick-mismatch", tick: 2, entities: []
  }, { episodeId: "ep", tick: 3 }), /must match/);
  assert.equal(memory.summary().observationCount, 0);
});

test("explicit authoritative transition exposes current state while preserving contradictory history", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("state-0", [{ id: "a", trackToken: "track-state", facts: {
    mode: { status: "present", value: "idle", temporal: { kind: "authoritative-snapshot" } }
  }}]), { episodeId: "ep-state", tick: 0 });
  memory.observe(frame("state-1", [{ id: "a2", trackToken: "track-state", facts: {
    mode: { status: "present", value: "active", temporal: {
      kind: "authoritative-transition", supersedesObservationId: "state-0"
    } }
  }}]), { episodeId: "ep-state", tick: 1 });
  const belief = memory.belief("tracked:track-state", "mode", { episodeId: "ep-state", tick: 1 });
  assert.equal(belief.state, "contested");
  assert.equal(belief.hypotheses.length, 2);
  assert.equal(belief.currentStateIsAuthoritative, true);
  assert.deepEqual(belief.currentState, {
    state: "present", value: "active", tick: 1, observationId: "state-1"
  });
});

test("authoritative transition cannot skip or misidentify the evidence it supersedes", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("state-0", [{ id: "a", trackToken: "track-state", facts: {
    mode: { status: "present", value: "idle", temporal: { kind: "authoritative-snapshot" } }
  }}]), { episodeId: "ep-state", tick: 0 });
  assert.throws(() => memory.observe(frame("state-1", [{ id: "a2", trackToken: "track-state", facts: {
    mode: { status: "present", value: "active", temporal: {
      kind: "authoritative-transition", supersedesObservationId: "not-state-0"
    } }
  }}]), { episodeId: "ep-state", tick: 1 }), /must supersede the latest/);
  assert.equal(memory.summary().observationCount, 1);
  assert.equal(memory.belief("tracked:track-state", "mode", { episodeId: "ep-state", tick: 0 }).currentState.value, "idle");
});


test("identical replay remains idempotent after later episode ticks", () => {
  const memory = new TemporalBeliefMemory();
  const original = frame("replay-old", [{ id: "a", trackToken: "track-a", facts: {
    x: { status: "present", value: 1 }
  }}]);
  memory.observe(original, { episodeId: "ep", tick: 1 });
  memory.observe(frame("later", []), { episodeId: "ep", tick: 3 });
  assert.deepEqual(memory.observe(original, { episodeId: "ep", tick: 1 }), {
    recorded: false, duplicateFrame: true, episodeId: "ep", tick: 1, subjects: []
  });
  assert.equal(memory.summary().observationCount, 2);
});

test("historical belief queries are rejected instead of exposing later aggregate evidence", () => {
  const memory = new TemporalBeliefMemory();
  memory.observe(frame("first", [{ id: "a", trackToken: "track-a", facts: {
    mode: { status: "present", value: "old", temporal: { kind: "authoritative-snapshot" } }
  }}]), { episodeId: "ep", tick: 1 });
  memory.observe(frame("second", [{ id: "a2", trackToken: "track-a", facts: {
    mode: { status: "present", value: "new", temporal: {
      kind: "authoritative-transition", supersedesObservationId: "first"
    } }
  }}]), { episodeId: "ep", tick: 3 });
  assert.throws(() => memory.belief("tracked:track-a", "mode", {
    episodeId: "ep", tick: 2
  }), /historical belief queries are unsupported/);
  const current = memory.belief("tracked:track-a", "mode", { episodeId: "ep", tick: 3 });
  assert.equal(current.currentState.value, "new");
  assert.equal(current.ageTicks, 0);
});
