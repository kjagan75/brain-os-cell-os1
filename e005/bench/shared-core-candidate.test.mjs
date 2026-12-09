import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KnowledgeClassification, restoreKnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { SqliteKnowledgeRevisionRepository } from "../../e0041p/src/sqlite-knowledge-revision-repository.mjs";
import { SharedCoreCandidatePolicy } from "./shared-core-candidate.mjs";
import { SharedKnowledgeLearningCycle } from "../../brain-os/learning/knowledge-improvement.mjs";
import { knowledgeClassificationMetadata } from "../../e0042b/src/knowledge-classification.mjs";

async function setup(t, episode, candidateOptions = {}) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-candidate-"));
  const filePath = join(directory, "shared.sqlite");
  const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const classificationStore = new KnowledgeClassification();
  const candidate = new SharedCoreCandidatePolicy({
    episode, classificationStore, knowledgeStore, revisionRepository, namespace: "candidate-test",
    learningParameters: { minimumIndependentEvidence: 4, minimumContradictions: 3, priorWeight: 1 },
    ...candidateOptions
  });
  t.after(async () => {
    await revisionRepository.close();
    await knowledgeStore.close();
    await rm(directory, { recursive: true, force: true });
  });
  return { candidate, revisionRepository, classificationStore };
}

function observation(index, value, overrides = {}) {
  return {
    index, value, context: "region-a",
    sourceId: "source-" + index, lineageId: "lineage-" + index,
    quality: 0.95, integrity: "verified", observedAt: 1800000000000 + index,
    ...overrides
  };
}

test("E005.3.3 control mode disables detector telemetry without changing the shared revision gate", async t => {
  const episode = { episodeId: "candidate-no-drift-control", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode, { driftDetectionEnabled: false });
  for (let index = 0; index < 3; index += 1) {
    await candidate.predict("region-a");
    await candidate.observe(observation(index, false));
  }
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 1);
  assert.equal(revisionRepository.listLearningJournal({
    beliefKey: "e005:candidate-test:region-a", eventType: "drift-detector"
  }).length, 0);
  assert.deepEqual(candidate.getTrace().filter(item => item.type === "drift-detector"), []);
});

test("benchmark candidate uses shared SQLite revision lifecycle and only revises after its evidence gate", async t => {
  const episode = { episodeId: "candidate-smoke", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository, classificationStore } = await setup(t, episode);
  let probability;
  for (let index = 0; index < 5; index += 1) {
    probability = await candidate.predict("region-a");
    await candidate.observe(observation(index, false));
  }
  assert.equal(probability, 0.284765625);
  const head = revisionRepository.getCurrent("e005:candidate-test:region-a");
  assert.equal(head.version, 2);
  assert.equal(head.record.metadata.learningState.probability, 0.18);
  assert.equal(classificationStore.getRecord(head.record.id).status, "validated");
  assert.equal(candidate.revisions.length, 1);
  assert.deepEqual(revisionRepository.listEvents("e005:candidate-test:region-a").map(event => event.eventType),
    ["bootstrap", "challenge", "revise"]);
});

test("benchmark candidate leaves low-quality observations unresolved", async t => {
  const episode = { episodeId: "candidate-low-quality", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  for (let index = 0; index < 5; index += 1) {
    await candidate.predict("region-a");
    const result = await candidate.observe(observation(index, false, { quality: 0.4 }));
    assert.equal(result.decision, "unresolved");
    assert.equal(result.reason, "insufficient-quality");
  }
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 1);
  assert.equal(candidate.revisions.length, 0);
});


test("forecasts adapt from recent independent evidence while validated revisions keep their stricter gate", async t => {
  const episode = { episodeId: "candidate-adaptive-forecast", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  let probability = 0.9;
  for (let index = 0; index < 7; index += 1) {
    probability = await candidate.predict("region-a");
    await candidate.observe(observation(index, false));
    if (index === 0) {
      assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 1);
    }
  }
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 2);
  assert.equal(candidate.revisions.length, 1, "every committed revision must be represented in benchmark metrics");
  assert.equal(candidate.revisions[0].before, 0.9);
  assert.equal(candidate.revisions[0].after, 0.18);
  assert.deepEqual(candidate.revisions[0].confirmationEvidence.map(item => item.index), [0, 1, 2, 3]);
  assert.ok(candidate.revisions[0].confirmationEvidence.every(item => item.contradicts));
  assert.deepEqual(candidate.revisions[0].confirmationWindowContradictionCounts, [4]);
  assert.equal(candidate.revisions[0].confirmationWindowEvidenceSize, 4);
  assert.ok(probability > 0.15 && probability < 0.17, "forecast should adapt gradually from independent evidence");
  assert.ok(Math.abs((await candidate.predict("region-a")) - 0.120135498046875) < 1e-12);
});

test("candidate retains a prediction when observation persistence fails and retries exactly once", async t => {
  const episode = { episodeId: "candidate-retry", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  await candidate.predict("region-a");

  const append = revisionRepository.appendLearningEvent.bind(revisionRepository);
  let failOnce = true;
  revisionRepository.appendLearningEvent = event => {
    if (failOnce && event.eventType === "observation") {
      failOnce = false;
      throw new Error("injected transient journal failure");
    }
    return append(event);
  };

  const input = observation(1, false, { quality: 0.4 });
  await assert.rejects(candidate.observe(input), /injected transient journal failure/);
  const retried = await candidate.observe(input);
  assert.equal(retried.decision, "unresolved");
  assert.equal(retried.reason, "insufficient-quality");
  assert.equal(revisionRepository.listLearningJournal().filter(item => item.type === "observation").length, 1);
  await assert.rejects(candidate.observe(input), /no preceding prediction/);
});


test("benchmark adapter restores pending predictions and existing beliefs after SQLite restart", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-adapter-restart-"));
  const filePath = join(directory, "shared.sqlite");
  let knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  let revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  let closed = false;
  t.after(async () => {
    if (!closed) {
      await revisionRepository.close();
      await knowledgeStore.close();
    }
    await rm(directory, { recursive: true, force: true });
  });

  const episode = {
    episodeId: "adapter-restart",
    initialBeliefs: { "region-a": 0.9 },
    observations: []
  };
  let classificationStore = new KnowledgeClassification();
  let candidate = new SharedCoreCandidatePolicy({
    episode, classificationStore, knowledgeStore, revisionRepository,
    namespace: "adapter-restart"
  });
  await candidate.predict("region-a");
  const originalBelief = revisionRepository.getCurrent("e005:adapter-restart:region-a");
  assert.equal(originalBelief.version, 1);

  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;

  knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  classificationStore = restoreKnowledgeClassification(knowledgeStore);
  candidate = new SharedCoreCandidatePolicy({
    episode, classificationStore, knowledgeStore, revisionRepository,
    namespace: "adapter-restart"
  });
  const resumed = await candidate.observe(observation(0, false));
  assert.equal(resumed.decision, "challenge");
  assert.equal(revisionRepository.getCurrent("e005:adapter-restart:region-a").version, 1);

  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;

  knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  classificationStore = restoreKnowledgeClassification(knowledgeStore);
  candidate = new SharedCoreCandidatePolicy({
    episode, classificationStore, knowledgeStore, revisionRepository,
    namespace: "adapter-restart"
  });
  const resumedForecast = await candidate.predict("region-a");
  assert.equal(resumedForecast, 0.675);
  assert.equal(revisionRepository.getCurrent("e005:adapter-restart:region-a").version, 1);
});

test("new contexts receive separate explicitly scoped beliefs", async t => {
  const episode = { episodeId: "candidate-context", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  assert.equal(await candidate.predict("region-a"), 0.9);
  assert.equal(await candidate.predict("region-b"), 0.5);
  await candidate.observe(observation(1, true));
  await candidate.observe(observation(2, false, { context: "region-b" }));
  assert.equal(await candidate.predict("region-a"), 0.925);
  assert.equal(await candidate.predict("region-b"), 0.375);
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-a").version, 1);
  assert.equal(revisionRepository.getCurrent("e005:candidate-test:region-b").version, 1);
});


test("classification projection survives closing and reopening the shared SQLite database", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-restart-"));
  const filePath = join(directory, "shared.sqlite");
  let knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  let revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  let closed = false;
  t.after(async () => {
    if (!closed) {
      await revisionRepository.close();
      await knowledgeStore.close();
    }
    await rm(directory, { recursive: true, force: true });
  });

  const classificationStore = new KnowledgeClassification();
  const candidate = new SharedCoreCandidatePolicy({
    episode: { episodeId: "restart-projection", initialBeliefs: { "region-a": 0.9 }, observations: [] },
    classificationStore, knowledgeStore, revisionRepository, namespace: "restart-projection",
    learningParameters: { minimumIndependentEvidence: 4, minimumContradictions: 3, priorWeight: 1 }
  });
  for (let index = 0; index < 5; index += 1) {
    await candidate.predict("region-a");
    await candidate.observe(observation(index, false));
  }
  const headBeforeClose = revisionRepository.getCurrent("e005:restart-projection:region-a");
  assert.equal(headBeforeClose.version, 2);

  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;

  knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  const restored = restoreKnowledgeClassification(knowledgeStore);
  const headAfterReopen = revisionRepository.getCurrent("e005:restart-projection:region-a");

  assert.deepEqual(restored.getRecord(headAfterReopen.record.id), {
    id: headAfterReopen.record.id,
    content: headAfterReopen.record.content,
    kind: "rule",
    status: "validated",
    confidence: 0.95,
    tags: ["e005-benchmark"],
    provenance: {
      sourceType: "experiment",
      sourceRef: "E005-shared-learning-cycle",
      recordedAt: headAfterReopen.record.createdAt
    },
    evidenceRefs: ["source-1", "source-2", "source-3", "source-4"]
  });
  assert.equal(headAfterReopen.version, 2);
  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;
});


test("fresh learning-cycle objects restore outstanding predictions and evidence windows", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-cycle-restart-"));
  const filePath = join(directory, "shared.sqlite");
  let knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  let revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  let closed = false;
  t.after(async () => {
    if (!closed) {
      await revisionRepository.close();
      await knowledgeStore.close();
    }
    await rm(directory, { recursive: true, force: true });
  });

  const initial = {
    id: "restart-belief", content: "The service is available",
    kind: "rule", status: "validated", confidence: 0.9, tags: ["restart"],
    provenance: {
      sourceType: "experiment", sourceRef: "restart-fixture",
      recordedAt: "2026-12-09T08:00:00.000Z"
    },
    evidenceRefs: ["initial-proof"]
  };
  await knowledgeStore.add({
    id: initial.id, content: initial.content, metadata: {
      learningState: { probability: 0.9, context: "region-a" },
      classification: knowledgeClassificationMetadata(initial)
    }
  });
  const firstClassification = new KnowledgeClassification({ records: [initial] });
  const firstCycle = new SharedKnowledgeLearningCycle({
    classificationStore: firstClassification, revisionRepository,
    minimumIndependentEvidence: 3, minimumContradictions: 2, priorWeight: 1
  });
  firstCycle.bootstrap({ beliefKey: "restart:belief", recordId: initial.id });
  const firstPrediction = firstCycle.predict({ beliefKey: "restart:belief", context: "region-a" });
  const firstObservation = firstCycle.observe({
    predictionId: firstPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "source-a", lineageId: "lineage-a",
      quality: 0.95, integrity: "verified", observedAt: "2026-12-09T08:01:00.000Z"
    }
  });
  assert.equal(firstObservation.independentObservations, 1);

  const outstanding = firstCycle.predict({ beliefKey: "restart:belief", context: "region-a" });
  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;

  knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  const restoredClassification = restoreKnowledgeClassification(knowledgeStore);
  const restoredCycle = new SharedKnowledgeLearningCycle({
    classificationStore: restoredClassification, revisionRepository,
    minimumIndependentEvidence: 3, minimumContradictions: 2, priorWeight: 1
  });
  assert.equal(
    restoredCycle.getTrace().filter(item => item.type === "prediction").length, 2
  );

  const secondObservation = restoredCycle.observe({
    predictionId: outstanding.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "source-b", lineageId: "lineage-b",
      quality: 0.95, integrity: "verified", observedAt: "2026-12-09T08:02:00.000Z"
    }
  });
  assert.equal(secondObservation.independentObservations, 1);
  assert.equal(revisionRepository.getCurrent("restart:belief").version, 1);

  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;
  knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  const secondRestoredClassification = restoreKnowledgeClassification(knowledgeStore);
  const secondRestoredCycle = new SharedKnowledgeLearningCycle({
    classificationStore: secondRestoredClassification, revisionRepository,
    minimumIndependentEvidence: 3, minimumContradictions: 2, priorWeight: 1
  });
  const thirdPrediction = secondRestoredCycle.predict({ beliefKey: "restart:belief", context: "region-a" });
  const thirdObservation = secondRestoredCycle.observe({
    predictionId: thirdPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "source-c", lineageId: "lineage-c",
      quality: 0.95, integrity: "verified", observedAt: "2026-12-09T08:03:00.000Z"
    }
  });
  assert.equal(thirdObservation.independentObservations, 2);
  assert.equal(thirdObservation.decision, "challenge");

  const fourthPrediction = secondRestoredCycle.predict({ beliefKey: "restart:belief", context: "region-a" });
  const fourthObservation = secondRestoredCycle.observe({
    predictionId: fourthPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "source-d", lineageId: "lineage-d",
      quality: 0.95, integrity: "verified", observedAt: "2026-12-09T08:04:00.000Z"
    }
  });
  assert.equal(fourthObservation.decision, "revised");
  assert.equal(revisionRepository.getCurrent("restart:belief").version, 2);
  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;
});




test("learning-cycle recovery paginates beyond 10,000 events and scopes restoration to one episode", async t => {
  const episode = { episodeId: "journal-recovery", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { revisionRepository, classificationStore } = await setup(t, episode);
  const beliefKey = "e005:journal-recovery:region-a";
  for (let index = 0; index < 10005; index += 1) {
    revisionRepository.appendLearningEvent({
      eventId: "recovery-event-" + index,
      eventType: "verification-selection",
      beliefKey,
      payload: { index },
      occurredAt: "2026-12-09T10:00:00.000Z"
    });
  }
  const pending = {
    predictionId: "recovery-pending-prediction",
    beliefKey, recordId: "recovery-record", version: 1,
    context: "region-a", target: "next-observation", probability: 0.9,
    dueAt: null, recordedAt: "2026-12-09T10:01:00.000Z"
  };
  revisionRepository.appendLearningEvent({
    eventId: "recovery-pending-prediction-event",
    eventType: "prediction", beliefKey,
    predictionId: pending.predictionId, payload: pending,
    occurredAt: pending.recordedAt
  });
  revisionRepository.appendLearningEvent({
    eventId: "foreign-episode-event",
    eventType: "verification-selection",
    beliefKey: "e005:another-episode:region-a",
    payload: { shouldNotRestore: true },
    occurredAt: pending.recordedAt
  });

  const restored = new SharedKnowledgeLearningCycle({
    classificationStore, revisionRepository,
    beliefKeyPrefix: "e005:journal-recovery:"
  });
  const trace = restored.getTrace();
  assert.equal(trace.length, 10006);
  assert.equal(trace[0].index, 0);
  assert.equal(trace.at(-1).predictionId, pending.predictionId);
  assert.ok(trace.every(item => item.shouldNotRestore !== true));
  assert.deepEqual(restored.getPendingPredictions(), [pending]);
});
