import test from "node:test";
import assert from "node:assert/strict";
import { generateEpisode, SCENARIO_IDS } from "../bench/scenarios.mjs";
import { createBaseline, BASELINE_IDS } from "../bench/baselines.mjs";
import { scoreEpisode } from "../bench/metrics.mjs";

test("all six scenario generators are deterministic for a fixed seed", () => {
  for (const scenario of SCENARIO_IDS) {
    const first = generateEpisode({ scenario, seed: 30001 });
    const second = generateEpisode({ scenario, seed: 30001 });
    assert.deepEqual(first, second);
  }
});

test("learner-facing episode does not expose hidden scenario labels or truth schedule", () => {
  for (const scenario of SCENARIO_IDS) {
    const { publicEpisode } = generateEpisode({ scenario, seed: 30002 });
    assert.equal(Object.hasOwn(publicEpisode, "scenario"), false);
    assert.equal(Object.hasOwn(publicEpisode, "truth"), false);
    assert.equal(Object.hasOwn(publicEpisode, "changePoints"), false);
    assert.equal(Object.hasOwn(publicEpisode, "evaluation"), false);
    for (const observation of publicEpisode.observations) {
      assert.equal(Object.hasOwn(observation, "truthProbability"), false);
    }
  }
});

test("misleading syndicated observations share one lineage and are low quality", () => {
  const { publicEpisode } = generateEpisode({ scenario: "misleading-dependent-evidence", seed: 30003 });
  const misleading = publicEpisode.observations.filter(item => item.lineageId === "single-origin-misleading-report");
  assert.equal(misleading.length, 15);
  assert.equal(new Set(misleading.map(item => item.lineageId)).size, 1);
  assert.ok(misleading.every(item => item.quality < 0.5));
});

test("context mismatch preserves explicit context labels in observations", () => {
  const { publicEpisode } = generateEpisode({ scenario: "context-definition-mismatch", seed: 30004 });
  assert.equal(publicEpisode.observations[0].context, "region-a");
  assert.equal(publicEpisode.observations[30].context, "region-b");
});

test("baseline controls expose identical prediction/observation contract", () => {
  const { publicEpisode } = generateEpisode({ scenario: "stationary-noise", seed: 30005 });
  for (const name of BASELINE_IDS) {
    const policy = createBaseline(name, publicEpisode);
    const prediction = policy.predict("region-a");
    assert.ok(prediction >= 0 && prediction <= 1);
    policy.observe(publicEpisode.observations[0]);
  }
});

test("no-update remains unchanged and naive overwrite follows the latest observation", () => {
  const { publicEpisode } = generateEpisode({ scenario: "stationary-noise", seed: 30006 });
  const noUpdate = createBaseline("no-update", publicEpisode);
  const naive = createBaseline("naive-overwrite", publicEpisode);
  const first = publicEpisode.observations[0];
  noUpdate.observe(first);
  naive.observe(first);
  assert.equal(noUpdate.predict("region-a"), 0.9);
  assert.equal(naive.predict("region-a"), first.value ? 1 : 0);
});

test("metric calculations match a hand-calculated fixture", () => {
  const result = scoreEpisode({
    predictions: [0.8, 0.2],
    observations: [{ value: true }, { value: false }],
    evaluation: { truth: [{ probability: 1 }, { probability: 0 }], changePoints: [] }
  });
  assert.equal(result.accuracy, 1);
  assert.ok(Math.abs(result.brierScore - 0.04) < 1e-12);
  assert.ok(Math.abs(result.expectedBrierScore - 0.04) < 1e-12);
  assert.equal(result.observations, 2);
});

test("metrics reject malformed or misaligned inputs", () => {
  assert.throws(() => scoreEpisode({ predictions: [2], observations: [{ value: true }], evaluation: { truth: [{ probability: 1 }] } }), /probabilities/);
  assert.throws(() => scoreEpisode({ predictions: [0.5], observations: [], evaluation: { truth: [] } }), /equal lengths/);
});
