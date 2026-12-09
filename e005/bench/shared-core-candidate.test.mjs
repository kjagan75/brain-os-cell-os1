import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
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

async function setup(t, episode) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-candidate-"));
  const filePath = join(directory, "shared.sqlite");
  const knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  const revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  const classificationStore = new KnowledgeClassification();
  const candidate = new SharedCoreCandidatePolicy({
    episode, classificationStore, knowledgeStore, revisionRepository, namespace: "candidate-test"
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

test("benchmark candidate uses shared SQLite revision lifecycle and only revises after its evidence gate", async t => {
  const episode = { episodeId: "candidate-smoke", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository, classificationStore } = await setup(t, episode);
  let probability;
  for (let index = 0; index < 4; index += 1) {
    probability = await candidate.predict("region-a");
    await candidate.observe(observation(index, false));
  }
  assert.equal(probability, 0.9);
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

test("new contexts receive separate explicitly scoped beliefs", async t => {
  const episode = { episodeId: "candidate-context", initialBeliefs: { "region-a": 0.9 }, observations: [] };
  const { candidate, revisionRepository } = await setup(t, episode);
  assert.equal(await candidate.predict("region-a"), 0.9);
  await candidate.observe(observation(1, true));
  assert.equal(await candidate.predict("region-b"), 0.5);
  await candidate.observe(observation(2, false, { context: "region-b" }));
  assert.equal(await candidate.predict("region-a"), 0.9);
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
    classificationStore, knowledgeStore, revisionRepository, namespace: "restart-projection"
  });
  for (let index = 0; index < 4; index += 1) {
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
    evidenceRefs: ["source-0", "source-1", "source-2", "source-3"]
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
  assert.equal(secondObservation.independentObservations, 2);

  const thirdPrediction = restoredCycle.predict({ beliefKey: "restart:belief", context: "region-a" });
  const thirdObservation = restoredCycle.observe({
    predictionId: thirdPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "source-c", lineageId: "lineage-c",
      quality: 0.95, integrity: "verified", observedAt: "2026-12-09T08:03:00.000Z"
    }
  });
  assert.equal(thirdObservation.decision, "revised");
  assert.equal(revisionRepository.getCurrent("restart:belief").version, 2);
  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;
});


test("P0.4 restores and continues learning in a genuinely fresh Node.js process after abrupt process exit", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-e005-process-restart-"));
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
    id: "process-restart-belief", content: "The service is available",
    kind: "rule", status: "validated", confidence: 0.9, tags: ["process-restart"],
    provenance: {
      sourceType: "experiment", sourceRef: "p04-process-restart",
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
  const firstCycle = new SharedKnowledgeLearningCycle({
    classificationStore: new KnowledgeClassification({ records: [initial] }),
    revisionRepository,
    minimumIndependentEvidence: 2,
    minimumContradictions: 2,
    priorWeight: 1
  });
  firstCycle.bootstrap({ beliefKey: "p04:process-restart", recordId: initial.id });
  const firstPrediction = firstCycle.predict({ beliefKey: "p04:process-restart", context: "region-a" });
  const firstObservation = firstCycle.observe({
    predictionId: firstPrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "process-source-a",
      lineageId: "process-lineage-a", quality: 0.95, integrity: "verified",
      observedAt: "2026-12-09T08:01:00.000Z"
    }
  });
  assert.equal(firstObservation.decision, "challenge");

  const outstanding = firstCycle.predict({ beliefKey: "p04:process-restart", context: "region-a" });
  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;

  const root = fileURLToPath(new URL("../../", import.meta.url));
  const childScript = `
    import { pathToFileURL } from "node:url";
    import { join } from "node:path";
    const [filePath, root, predictionId] = process.argv.slice(1);
    const load = path => import(pathToFileURL(join(root, path)).href);
    const [{ SqliteKnowledgeStore }, { SqliteKnowledgeRevisionRepository },
      { restoreKnowledgeClassification }, { SharedKnowledgeLearningCycle }] = await Promise.all([
        load("e0041p/src/sqlite-knowledge-store.mjs"),
        load("e0041p/src/sqlite-knowledge-revision-repository.mjs"),
        load("e0042b/src/knowledge-classification.mjs"),
        load("brain-os/learning/knowledge-improvement.mjs")
      ]);
    const store = await new SqliteKnowledgeStore({ filePath }).open();
    const revisions = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
    const cycle = new SharedKnowledgeLearningCycle({
      classificationStore: restoreKnowledgeClassification(store),
      revisionRepository: revisions,
      minimumIndependentEvidence: 2,
      minimumContradictions: 2,
      priorWeight: 1
    });
    if (!cycle.getTrace().some(item => item.type === "prediction" && item.predictionId === predictionId)) {
      throw new Error("fresh process did not restore the outstanding prediction");
    }
    const result = cycle.observe({
      predictionId,
      observation: {
        value: false, context: "region-a", sourceId: "process-source-b",
        lineageId: "process-lineage-b", quality: 0.95, integrity: "verified",
        observedAt: "2026-12-09T08:02:00.000Z"
      }
    });
    if (result.decision !== "revised") throw new Error("fresh process did not continue the evidence window: " + JSON.stringify(result));
    await new Promise(resolve => process.stdout.write(JSON.stringify({ decision: result.decision, currentRecordId: result.currentRecordId }), resolve));
    // Intentionally terminate without closing SQLite handles: the next process
    // must recover from committed durable state, not inherited in-memory objects.
    process.exit(0);
  `;
  const child = spawnSync(process.execPath, [
    "--input-type=module", "-e", childScript, filePath, root, outstanding.predictionId
  ], { encoding: "utf8", timeout: 30000 });
  assert.equal(child.status, 0, child.stderr || child.stdout);
  const childResult = JSON.parse(child.stdout);
  assert.equal(childResult.decision, "revised");
  assert.ok(childResult.currentRecordId);

  knowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  revisionRepository = await new SqliteKnowledgeRevisionRepository({ filePath }).open();
  closed = false;
  const restoredClassification = restoreKnowledgeClassification(knowledgeStore);
  const head = revisionRepository.getCurrent("p04:process-restart");
  assert.equal(head.version, 2);
  assert.equal(head.record.id, childResult.currentRecordId);
  assert.equal(restoredClassification.getRecord(head.record.id).status, "validated");
  assert.deepEqual(revisionRepository.listEvents("p04:process-restart").map(event => event.eventType),
    ["bootstrap", "challenge", "revise"]);
  assert.equal(revisionRepository.listLearningJournal({
    beliefKey: "p04:process-restart", eventType: "observation"
  }).length, 2);

  const afterCrashCycle = new SharedKnowledgeLearningCycle({
    classificationStore: restoredClassification,
    revisionRepository,
    minimumIndependentEvidence: 2,
    minimumContradictions: 2,
    priorWeight: 1
  });
  const duplicateLineagePrediction = afterCrashCycle.predict({
    beliefKey: "p04:process-restart", context: "region-a"
  });
  const duplicateLineage = afterCrashCycle.observe({
    predictionId: duplicateLineagePrediction.predictionId,
    observation: {
      value: false, context: "region-a", sourceId: "process-source-b",
      lineageId: "process-lineage-b", quality: 0.95, integrity: "verified",
      observedAt: "2026-12-09T08:03:00.000Z"
    }
  });
  assert.equal(duplicateLineage.decision, "unresolved");
  assert.equal(duplicateLineage.reason, "dependent-evidence-lineage");
  await revisionRepository.close();
  await knowledgeStore.close();
  closed = true;
});
