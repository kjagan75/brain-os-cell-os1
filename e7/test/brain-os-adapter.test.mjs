import test from "node:test";
import assert from "node:assert/strict";
import { PartialObservabilityAdapter } from "../src/brain-os-adapter.mjs";

test("optional BRAIN-OS adapter exposes memory and safe observation recommendations", () => {
  const adapter = new PartialObservabilityAdapter();
  const result = adapter.ingest({
    observationId: "adapter-frame",
    entities: [{ id: "local-a", trackToken: "track-a", facts: {
      type: { status: "present", value: "sensor" }
    }}]
  }, { episodeId: "adapter-episode", tick: 0 });
  assert.equal(result.recorded, true);
  assert.equal(adapter.queryBelief("tracked:track-a", "type", {
    episodeId: "adapter-episode", tick: 0
  }).state, "present");
  const prior = [{ hypothesis: "A", probability: 0.5 }, { hypothesis: "B", probability: 0.5 }];
  const recommendation = adapter.recommendObservation([{
    id: "inspect-a", cost: 1, prior,
    outcomes: [
      { id: "a", probability: 0.5, posterior: [{ hypothesis: "A", probability: 1 }] },
      { id: "b", probability: 0.5, posterior: [{ hypothesis: "B", probability: 1 }] }
    ]
  }]);
  assert.equal(recommendation.selected, "inspect-a");
  assert.equal(adapter.status().observationCount, 1);
});

test("adapter rejects undeclared evaluator fields and does not execute requests", () => {
  const adapter = new PartialObservabilityAdapter();
  assert.throws(() => adapter.recommendObservation([{
    id: "unsafe", cost: 1, latentTruth: "A",
    prior: [{ hypothesis: "A", probability: 1 }],
    outcomes: [{ id: "a", probability: 1, posterior: [{ hypothesis: "A", probability: 1 }] }]
  }]), /undeclared fields/);
});
