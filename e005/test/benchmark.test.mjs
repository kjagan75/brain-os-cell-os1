import test from "node:test";
import assert from "node:assert/strict";
import { generateEpisode, SCENARIO_IDS } from "../bench/scenarios.mjs";
import { createBaseline, BASELINE_IDS } from "../bench/baselines.mjs";
import { scoreEpisode } from "../bench/metrics.mjs";

test("all scenario generators are deterministic for a fixed seed", () => {
  for (const scenario of SCENARIO_IDS) assert.deepEqual(generateEpisode({ scenario, seed: 30001 }), generateEpisode({ scenario, seed: 30001 }));
});

test("learner-facing episode does not expose hidden scenario labels or truth schedule", () => {
  for (const scenario of SCENARIO_IDS) {
    const { publicEpisode } = generateEpisode({ scenario, seed: 30002 });
    for (const hidden of ["scenario", "seed", "truth", "changePoints", "evaluation"]) assert.equal(Object.hasOwn(publicEpisode, hidden), false);
    for (const observation of publicEpisode.observations) assert.equal(Object.hasOwn(observation, "truthProbability"), false);
  }
});

test("stationary scenario has stable truth and independent lineages", () => {
  const { publicEpisode, evaluation } = generateEpisode({ scenario: "stationary-noise", seed: 30003 });
  assert.ok(evaluation.truth.every(item => item.probability === 0.9));
  assert.equal(new Set(publicEpisode.observations.map(item => item.lineageId)).size, 60);
});

test("reliable contradiction uses high-quality independent evidence after its change point", () => {
  const { publicEpisode, evaluation } = generateEpisode({ scenario: "reliable-contradiction", seed: 30004 });
  assert.deepEqual(evaluation.changePoints, [30]);
  assert.ok(publicEpisode.observations.slice(30).every(item => item.quality >= 0.9 && item.integrity === "verified" && item.lineageId.startsWith("independent-")));
  assert.ok(evaluation.truth.slice(0, 30).every(item => item.probability === 0.9));
  assert.ok(evaluation.truth.slice(30).every(item => item.probability === 0.1));
});

test("distribution shift changes the underlying outcome distribution at its change point", () => {
  const { evaluation } = generateEpisode({ scenario: "distribution-shift", seed: 30005 });
  assert.deepEqual(evaluation.changePoints, [30]); assert.equal(evaluation.truth[29].probability, 0.9); assert.equal(evaluation.truth[30].probability, 0.35);
});

test("return-to-baseline scenario has two independently scored distribution changes", () => {
  const { evaluation } = generateEpisode({ scenario: "return-to-baseline", seed: 53001 });
  assert.deepEqual(evaluation.changePoints, [30, 45]);
  assert.equal(evaluation.truth[29].probability, 0.9);
  assert.equal(evaluation.truth[30].probability, 0.35);
  assert.equal(evaluation.truth[44].probability, 0.35);
  assert.equal(evaluation.truth[45].probability, 0.9);
});

test("transient noise is a bounded low-quality burst while truth remains stable", () => {
  const { publicEpisode, evaluation } = generateEpisode({ scenario: "transient-noise", seed: 30006 });
  assert.ok(evaluation.truth.every(item => item.probability === 0.9));
  assert.ok(publicEpisode.observations.slice(20, 25).every(item => item.quality === 0.45 && item.integrity === "verified"));
  assert.ok([...publicEpisode.observations.slice(0, 20), ...publicEpisode.observations.slice(25)].every(item => item.quality === 0.95));
});

test("misleading syndicated evidence has one low-quality unverified lineage", () => {
  const { publicEpisode, evaluation } = generateEpisode({ scenario: "misleading-dependent-evidence", seed: 30007 });
  const misleading = publicEpisode.observations.slice(30, 45);
  assert.equal(misleading.length, 15);
  assert.ok(misleading.every(item => item.lineageId === "single-origin-misleading-report" && item.quality < 0.5 && item.integrity === "unverified"));
  assert.ok(evaluation.truth.every(item => item.probability === 0.9));
});

test("context mismatch preserves separately scoped claims without global change point", () => {
  const { publicEpisode, evaluation } = generateEpisode({ scenario: "context-definition-mismatch", seed: 30008 });
  assert.equal(publicEpisode.observations[0].context, "region-a"); assert.equal(publicEpisode.observations[30].context, "region-b");
  assert.ok(evaluation.truth.slice(0, 30).every(item => item.context === "region-a" && item.probability === 0.9));
  assert.ok(evaluation.truth.slice(30).every(item => item.context === "region-b" && item.probability === 0.1));
  assert.deepEqual(evaluation.changePoints, []);
});

test("baseline controls expose identical prediction/observation contract", () => {
  const { publicEpisode } = generateEpisode({ scenario: "stationary-noise", seed: 30009 });
  for (const name of BASELINE_IDS) { const policy = createBaseline(name, publicEpisode); assert.ok(policy.predict("region-a") >= 0 && policy.predict("region-a") <= 1); policy.observe(publicEpisode.observations[0]); }
});

test("no-update remains unchanged and naive overwrite follows latest observation", () => {
  const { publicEpisode } = generateEpisode({ scenario: "stationary-noise", seed: 30010 });
  const noUpdate = createBaseline("no-update", publicEpisode), naive = createBaseline("naive-overwrite", publicEpisode), first = publicEpisode.observations[0];
  noUpdate.observe(first); naive.observe(first); assert.equal(noUpdate.predict("region-a"), 0.9); assert.equal(naive.predict("region-a"), first.value ? 1 : 0);
});

test("majority-recency applies prior weight and deterministic latest-observation tie break", () => {
  const episode = { episodeId: "tie-break", initialBeliefs: { "region-a": 0.5 }, observations: [] };
  const majority = createBaseline("majority-recency", episode, { window: 7, priorWeight: 3 });
  assert.equal(majority.predict("region-a"), 0.5); majority.observe({ index: 0, context: "region-a", value: true }); majority.observe({ index: 1, context: "region-a", value: false });
  assert.ok(majority.predict("region-a") < 0.5 && majority.predict("region-a") > 0.499999999);
});

test("baseline policies isolate state by context", () => {
  const episode = { episodeId: "context-isolation", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const naive = createBaseline("naive-overwrite", episode);
  naive.observe({ index: 0, context: "region-a", value: false }); naive.observe({ index: 1, context: "region-b", value: true });
  assert.equal(naive.predict("region-a"), 0); assert.equal(naive.predict("region-b"), 1);
  const majority = createBaseline("majority-recency", episode, { window: 3, priorWeight: 3 });
  for (let index = 0; index < 3; index += 1) { majority.observe({ index, context: "region-a", value: false }); majority.observe({ index: index + 3, context: "region-b", value: true }); }
  assert.equal(majority.predict("region-a"), 0); assert.equal(majority.predict("region-b"), 1);
});

test("baseline execution reproduces predictions and revision traces", () => {
  const { publicEpisode } = generateEpisode({ scenario: "distribution-shift", seed: 30011 });
  const run = () => BASELINE_IDS.map(name => {
    const policy = createBaseline(name, publicEpisode, { window: 7, priorWeight: 3 }), predictions = [];
    for (const observation of publicEpisode.observations) { predictions.push(policy.predict(observation.context)); policy.observe(observation); }
    return { name, predictions, revisions: policy.revisions };
  });
  assert.deepEqual(run(), run());
});

test("regression counts only a revision that turns a correct decision into a wrong one", () => {
  const observations = [true, false, false].map((value, index) => ({ value, context: "a", sourceId: `s${index}`, lineageId: `l${index}`, quality: 1, integrity: "verified", observedAt: index }));
  const result = scoreEpisode({
    predictions: [0.9, 0.9, 0.1], observations,
    evaluation: { truth: [0.9, 0.9, 0.9].map(probability => ({ probability, context: "a" })), changePoints: [] },
    revisions: [{ index: 1, context: "a", before: 0.9, after: 0.1 }, { index: 2, context: "a", before: 0.1, after: 0.9 }]
  });
  assert.equal(result.regressionCount, 1); assert.equal(result.regressionOpportunities, 2); assert.equal(result.regressionRate, 0.5); assert.equal(result.falseRevisionCount, 1);
});

test("revision precision, correction recall and detection delay are computed", () => {
  const result = scoreEpisode({
    predictions: [0.9, 0.9, 0.1, 0.1],
    observations: [true, true, false, false].map((value, index) => ({ value, context: "a", sourceId: `s${index}`, lineageId: `l${index}`, quality: 1, integrity: "verified", observedAt: index })),
    evaluation: { truth: [0.9, 0.9, 0.1, 0.1].map(probability => ({ probability, context: "a" })), changePoints: [2] },
    revisions: [{ index: 2, context: "a", before: 0.9, after: 0.1 }]
  });
  assert.equal(result.revisionCount, 1); assert.equal(result.correctionPrecision, 1); assert.equal(result.correctionRecall, 1); assert.equal(result.meanDetectionDelay, 0); assert.equal(result.falseRevisionCount, 0);
});

test("metrics reject malformed or misaligned inputs", () => {
  assert.throws(() => scoreEpisode({ predictions: [2], observations: [{ value: true }], evaluation: { truth: [{ probability: 1 }] } }), /probabilities/);
  assert.throws(() => scoreEpisode({ predictions: [0.5], observations: [], evaluation: { truth: [] } }), /equal lengths/);
});

test("naive overwrite is demonstrably vulnerable to one transient or low-quality dependent observation", () => {
  const episode = { episodeId: "known-baseline-failure", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  for (const observation of [
    { index: 20, context: "region-a", value: false, quality: 0.45, integrity: "verified", lineageId: "transient-sensor" },
    { index: 30, context: "region-a", value: false, quality: 0.1, integrity: "unverified", lineageId: "single-origin" }
  ]) {
    const noUpdate = createBaseline("no-update", episode);
    const naive = createBaseline("naive-overwrite", episode);
    noUpdate.observe(observation);
    naive.observe(observation);
    assert.equal(noUpdate.predict("region-a"), 0.9);
    assert.equal(naive.predict("region-a"), 0);
  }
});
