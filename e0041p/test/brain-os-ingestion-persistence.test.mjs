import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteIngestionRepository } from "../src/sqlite-ingestion-repository.mjs";
import { SqliteKnowledgeStore } from "../src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { BrainOsIngestionPipeline, BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { toBrainOsKnowledgeRecords } from "../../thirukkural/src/brain-os-knowledge-adapter.mjs";

const source = {
  sourceId: "p2-restart-fixture", name: "Reviewed restart fixtures",
  sourceType: "human_review", licence: "CC-BY-4.0",
  uri: "fixture://brain-os/p2/restart", register: "modern",
  languages: ["ta", "en"]
};
const timestamp = "2026-12-07T18:00:00.000Z";
const record = (recordId, surface = "மரம்", language = "ta") => ({
  schemaVersion: 1, recordId, language, unitType: "lexeme",
  register: "modern", surface, normalised: surface.normalize("NFC"),
  reviewStatus: "approved",
  claims: [{
    claimId: "meaning-1", type: "meaning", value: "tree",
    confidence: 0.9, evidenceRefs: ["fixture:reviewed-1"]
  }],
  provenance: {
    sourceId: source.sourceId, sourceType: source.sourceType,
    locator: recordId, licence: source.licence, recordedAt: timestamp
  }
});

async function tempDatabase(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-p2-sqlite-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "brain-os.sqlite");
}

function makePipeline(repository, classificationStore) {
  const sourceRegistry = new BrainOsSourceRegistry();
  sourceRegistry.register(source);
  return new BrainOsIngestionPipeline({
    sourceRegistry, repository, classificationStore,
    adaptRecord: input => toBrainOsKnowledgeRecords(input)
  });
}

test("P2 resumes after process-style restart and restores shared E004 knowledge", async t => {
  const filePath = await tempDatabase(t);
  const records = [record("restart-ta-001"), record("restart-en-002", "tree", "en")];

  const firstRepository = await new SqliteIngestionRepository({ filePath }).open();
  const firstClassification = new KnowledgeClassification();
  const firstPipeline = makePipeline(firstRepository, firstClassification);
  const first = await firstPipeline.ingest({
    runId: "restart-run-001", sourceId: source.sourceId, records, batchSize: 1
  });
  assert.equal(first.status, "paused");
  assert.equal(first.cursor, 1);
  assert.equal(first.accepted, 1);
  assert.equal(firstClassification.recordCount, 1);
  await firstRepository.close();

  const restartedRepository = await new SqliteIngestionRepository({ filePath }).open();
  const restartedClassification = new KnowledgeClassification();
  const restartedPipeline = makePipeline(restartedRepository, restartedClassification);
  const resumed = await restartedPipeline.ingest({
    runId: "restart-run-001", sourceId: source.sourceId, records, batchSize: 1
  });

  assert.equal(resumed.status, "completed");
  assert.equal(resumed.cursor, 2);
  assert.equal(resumed.accepted, 2);
  assert.equal(restartedClassification.recordCount, 2);
  const persistedRecords = await restartedRepository.listRecords();
  const restoredIds = persistedRecords.flatMap(item => item.knowledgeIds);
  assert.equal(restoredIds.length, 2);
  for (const id of restoredIds) assert.ok(restartedClassification.getRecord(id));

  const sharedKnowledgeStore = await new SqliteKnowledgeStore({ filePath }).open();
  assert.equal(sharedKnowledgeStore.count, 2);
  assert.equal(sharedKnowledgeStore.revision, 2);
  await sharedKnowledgeStore.close();
  await restartedRepository.close();
});

test("P2 quarantine survives repository restart", async t => {
  const filePath = await tempDatabase(t);
  const repository = await new SqliteIngestionRepository({ filePath }).open();
  const classification = new KnowledgeClassification();
  const pipeline = makePipeline(repository, classification);
  const invalid = {
    ...record("bad-source-record"),
    provenance: { ...record("bad-source-record").provenance, sourceId: "wrong-source" }
  };
  const result = await pipeline.ingest({
    runId: "quarantine-run-001", sourceId: source.sourceId, records: [invalid]
  });
  assert.equal(result.rejected, 1);
  await repository.close();

  const reopened = await new SqliteIngestionRepository({ filePath }).open();
  const quarantined = await reopened.listQuarantine();
  assert.equal(quarantined.length, 1);
  assert.match(quarantined[0].reason, /sourceId does not match/);
  assert.equal(quarantined[0].record.recordId, "bad-source-record");
  await reopened.close();
});
