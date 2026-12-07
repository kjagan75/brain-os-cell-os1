import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildTamilAcquisitionRecords, runTamilAcquisition } from "../src/brain-os-language-acquisition.mjs";
import { BrainOsSourceRegistry, InMemoryIngestionRepository } from "../../brain-os/learning/ingestion.mjs";
import { SqliteIngestionRepository } from "../../e0041p/src/sqlite-ingestion-repository.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";

const source = {
  sourceId: "fixture:tamil-acquisition",
  name: "Purpose-built Tamil acquisition fixture",
  sourceType: "corpus",
  licence: "CC0-1.0",
  uri: "fixture://tamil-acquisition",
  register: "modern",
  languages: ["ta"]
};
const recordedAt = "2026-12-07T20:00:00.000Z";

test("acquires only recognised Tamil tokens and retains unknown words as unresolved", () => {
  const result = buildTamilAcquisitionRecords({
    entries: [{ locator: "sentence-001", text: "நான் இன்று பள்ளிக்கு செல்கிறேன் அறியாதசொல்." }],
    source, recordedAt
  });
  assert.ok(result.records.length > 0);
  assert.ok(result.records.every(record => record.reviewStatus === "candidate"));
  assert.ok(result.records.every(record => record.provenance.licence === "CC0-1.0"));
  assert.ok(result.diagnostics.some(item => item.status === "analysed" && item.unknownTokens.includes("அறியாதசொல்")));
  assert.ok(result.diagnostics.some(item => item.token === "அறியாதசொல்" && item.status === "unresolved"));
});

test("records exact Unicode code-point spans for Tamil source tokens", () => {
  const text = "தமிழ், நான் இன்று";
  const result = buildTamilAcquisitionRecords({
    entries: [{ locator: "sentence-002", text }], source, recordedAt
  });
  const points = Array.from(text);
  for (const record of result.records) {
    const { start, end } = record.sourceSpan;
    assert.equal(points.slice(start, end).join(""), record.surface);
  }
  assert.ok(result.records.some(record => record.surface === "தமிழ்"));
});

test("candidate IDs and evidence references are deterministic", () => {
  const input = { entries: [{ locator: "sentence-003", text: "நான் இன்று" }], source, recordedAt };
  const first = buildTamilAcquisitionRecords(input);
  const second = buildTamilAcquisitionRecords(input);
  assert.deepEqual(first.records, second.records);
  assert.ok(first.records.every(record => record.claims.every(claim =>
    claim.evidenceRefs[0].startsWith("fixture:tamil-acquisition#sentence-003:codepoints:")
  )));
});

test("rejects duplicate locators and sources that do not allow Tamil", () => {
  assert.throws(() => buildTamilAcquisitionRecords({
    entries: [{ locator: "same", text: "தமிழ்" }, { locator: "same", text: "நான்" }],
    source, recordedAt
  }), /duplicate source locator/);
  assert.throws(() => buildTamilAcquisitionRecords({
    entries: [{ locator: "x", text: "தமிழ்" }],
    source: { ...source, languages: ["en"] }, recordedAt
  }), /allow Tamil/);
});

test("routes acquired candidates through shared P2 ingestion and E004.2B without self-approval", async () => {
  const sourceRegistry = new BrainOsSourceRegistry();
  const repository = new InMemoryIngestionRepository();
  const records = new Map();
  const classificationStore = {
    addRecord(record) {
      if (records.has(record.id)) throw new Error("duplicate knowledge record");
      records.set(record.id, structuredClone(record));
      return structuredClone(record);
    },
    getRecord(id) { return records.get(id) ?? null; }
  };
  const result = await runTamilAcquisition({
    entries: [{ locator: "sentence-004", text: "நான் இன்று" }],
    source, recordedAt, runId: "run:tamil-001",
    sourceRegistry, repository, classificationStore, batchSize: 10
  });
  assert.equal(result.run.status, "completed");
  assert.ok(result.run.accepted > 0);
  assert.ok([...records.values()].every(record => record.status === "hypothesis"));
  assert.ok((await repository.listRecords()).length > 0);
});

test("requires explicit reproducible provenance timestamp", () => {
  assert.throws(() => buildTamilAcquisitionRecords({
    entries: [{ locator: "sentence-005", text: "தமிழ்" }], source
  }), /recordedAt/);
});


test("Tamil acquisition resumes after restart and persists candidates in the shared E004.1P SQLite store", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-p4-2-sqlite-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  const entries = [{ locator: "restart-sentence-001", text: "நான் இன்று பள்ளிக்கு செல்கிறேன்" }];
  const runId = "run:tamil-sqlite-restart-001";

  const firstRepository = await new SqliteIngestionRepository({ filePath }).open();
  const firstClassification = new KnowledgeClassification();
  const first = await runTamilAcquisition({
    entries, source, recordedAt, runId,
    sourceRegistry: new BrainOsSourceRegistry(),
    repository: firstRepository,
    classificationStore: firstClassification,
    batchSize: 1
  });
  assert.ok(first.records.length > 1, "fixture must span multiple ingestion batches");
  assert.equal(first.run.status, "paused");
  assert.equal(first.run.accepted, 1);
  await firstRepository.close();

  const restartedRepository = await new SqliteIngestionRepository({ filePath }).open();
  const restartedClassification = new KnowledgeClassification();
  const resumed = await runTamilAcquisition({
    entries, source, recordedAt, runId,
    sourceRegistry: new BrainOsSourceRegistry(),
    repository: restartedRepository,
    classificationStore: restartedClassification,
    batchSize: 25
  });
  assert.equal(resumed.run.status, "completed");
  assert.equal(resumed.run.accepted, first.records.length);
  const accepted = await restartedRepository.listRecords();
  assert.equal(accepted.length, first.records.length);
  assert.ok(accepted.every(item => item.knowledgeRecords.every(record => record.status === "hypothesis")));
  assert.ok(accepted.flatMap(item => item.knowledgeIds).every(id => restartedClassification.getRecord(id)));

  const sharedStore = await new SqliteKnowledgeStore({ filePath }).open();
  assert.equal(sharedStore.count, first.records.length * 2);
  assert.equal(sharedStore.revision, first.records.length * 2);
  await sharedStore.close();
  await restartedRepository.close();
});
