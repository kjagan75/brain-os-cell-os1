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
  assert.ok(misleading.every(item => item.integrity === "unverified"));
});

test("context mismatch preserves separate contexts and is not labelled as a global belief change", () => {
  const { publicEpisode, evaluation } = generateEpisode({ scenario: "context-definition-mismatch", seed: 30004 });
  assert.equal(publicEpisode.observations[0].context, "region-a");
  assert.equal(publicEpisode.observations[30].context, "region-b");
  assert.deepEqual(evaluation.changePoints, []);
});

test("distribution shift changes the underlying outcome distribution across the declared change point", () => {
  const { evaluation } = generateEpisode({ scenario: "distribution-shift", seed: 300041 });
  assert.deepEqual(evaluation.changePoints, [30]);
  assert.equal(evaluation.truth[29].probability, 0.9);
  assert.equal(evaluation.truth[30].probability, 0.35);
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

test("majority-recency applies manifest prior weight and breaks exact ties by latest observation", () => {
  const episode = { episodeId: "tie-break", initialBeliefs: { "region-a": 0.5 }, observations: [] };
  const majority = createBaseline("majority-recency", episode, { window: 7, priorWeight: 3 });
  assert.equal(majority.predict("region-a"), 0.5);
  majority.observe({ index: 0, context: "region-a", value: true });
  majority.observe({ index: 1, context: "region-a", value: false });
  assert.ok(majority.predict("region-a") < 0.5);
  assert.ok(majority.predict("region-a") > 0.499999999);
});

test("baseline policies do not mix evidence across distinct contexts", () => {
  const episode = {
    episodeId: "context-isolation",
    initialBeliefs: { "region-a": 0.9 },
    observations: []
  };
  const naive = createBaseline("naive-overwrite", episode);
  naive.observe({ index: 0, context: "region-a", value: false });
  naive.observe({ index: 1, context: "region-b", value: true });
  assert.equal(naive.predict("region-a"), 0);
  assert.equal(naive.predict("region-b"), 1);

  const majority = createBaseline("majority-recency", episode, { window: 3, priorWeight: 3 });
  for (let index = 0; index < 3; index += 1) {
    majority.observe({ index, context: "region-a", value: false });
    majority.observe({ index: index + 3, context: "region-b", value: true });
  }
  assert.equal(majority.predict("region-a"), 0);
  assert.equal(majority.predict("region-b"), 1);
});


test("naive overwrite accepts a single low-quality dependent observation without validation", () => {
  const episode = { episodeId: "low-quality", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const noUpdate = createBaseline("no-update", episode);
  const naive = createBaseline("naive-overwrite", episode);
  const misleading = {
    index: 0,
    context: "region-a",
    value: false,
    sourceId: "copy-1",
    lineageId: "one-origin",
    quality: 0.1,
    integrity: "unverified",
    observedAt: 1
  };
  noUpdate.observe(misleading);
  naive.observe(misleading);
  assert.equal(noUpdate.predict("region-a"), 0.9);
  assert.equal(naive.predict("region-a"), 0);
});

test("majority-recency dampens a single transient observation relative to naive overwrite", () => {
  const episode = { episodeId: "transient", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const naive = createBaseline("naive-overwrite", episode);
  const majority = createBaseline("majority-recency", episode, { window: 7 });
  const transient = { index: 20, context: "region-a", value: false };
  naive.observe(transient);
  majority.observe(transient);
  assert.equal(naive.predict("region-a"), 0);
  assert.ok(majority.predict("region-a") > 0.5);
});

test("metric calculations match a hand-calculated fixture", () => {
  const result = scoreEpisode({
    predictions: [0.8, 0.2],
    observations: [
      { value: true, context: "a", sourceId: "s1", lineageId: "l1", quality: 1, integrity: "verified", observedAt: 1 },
      { value: false, context: "a", sourceId: "s2", lineageId: "l2", quality: 1, integrity: "verified", observedAt: 2 }
    ],
    evaluation: { truth: [{ probability: 1, context: "a" }, { probability: 0, context: "a" }], changePoints: [] }
  });
  assert.equal(result.accuracy, 1);
  assert.equal(result.expectedAccuracy, 1);
  assert.ok(Math.abs(result.brierScore - 0.04) < 1e-12);
  assert.ok(Math.abs(result.expectedBrierScore - 0.04) < 1e-12);
  assert.equal(result.expectedDecisionUtility, 1);
  assert.equal(result.observations, 2);
  assert.equal(result.independentLineageCount, 2);
  assert.equal(result.auditCompletenessRate, 1);
});

test("revision precision, correction recall and detection delay are computed", () => {
  const result = scoreEpisode({
    predictions: [0.9, 0.9, 0.1, 0.1],
    observations: [true, true, false, false].map((value, index) => ({
      value, context: "a", sourceId: `s${index}`, lineageId: `l${index}`, quality: 1, integrity: "verified", observedAt: index
    })),
    evaluation: {
      truth: [0.9, 0.9, 0.1, 0.1].map((probability, index) => ({ probability, context: "a" })),
      changePoints: [2]
    },
    revisions: [{ index: 2, context: "a", before: 0.9, after: 0.1 }]
  });
  assert.equal(result.revisionCount, 1);
  assert.equal(result.correctionPrecision, 1);
  assert.equal(result.correctionRecall, 1);
  assert.equal(result.meanDetectionDelay, 0);
  assert.equal(result.falseRevisionCount, 0);
});

test("metrics reject malformed or misaligned inputs", () => {
  assert.throws(() => scoreEpisode({ predictions: [2], observations: [{ value: true }], evaluation: { truth: [{ probability: 1 }] } }), /probabilities/);
  assert.throws(() => scoreEpisode({ predictions: [0.5], observations: [], evaluation: { truth: [] } }), /equal lengths/);
});
