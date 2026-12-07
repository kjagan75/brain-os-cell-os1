import test from "node:test";
import assert from "node:assert/strict";
import {
  BrainOsIngestionPipeline, BrainOsSourceRegistry, InMemoryIngestionRepository,
  contentFingerprint, validateSourceDescriptor
} from "./ingestion.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { toBrainOsKnowledgeRecords } from "../../thirukkural/src/brain-os-knowledge-adapter.mjs";

const source = {
  sourceId: "fixture-ta-en-001", name: "Reviewed bilingual fixtures",
  sourceType: "human_review", licence: "CC-BY-4.0",
  uri: "fixture://brain-os/p2/ta-en", register: "modern",
  languages: ["ta", "en"]
};
const timestamp = "2026-12-07T18:00:00.000Z";
const record = (recordId, surface = "மரம்") => ({
  schemaVersion: 1, recordId, language: "ta", unitType: "lexeme",
  register: "modern", surface, normalised: surface.normalize("NFC"),
  reviewStatus: "approved",
  claims: [{ claimId: "claim-1", type: "meaning", value: "tree", confidence: 0.9, evidenceRefs: ["fixture:1"] }],
  provenance: { sourceId: source.sourceId, sourceType: "human_review", locator: recordId, licence: source.licence, recordedAt: timestamp }
});

function setup() {
  const sourceRegistry = new BrainOsSourceRegistry();
  sourceRegistry.register(source);
  const repository = new InMemoryIngestionRepository();
  const classificationStore = new KnowledgeClassification();
  const pipeline = new BrainOsIngestionPipeline({
    sourceRegistry, repository, classificationStore,
    adaptRecord: input => toBrainOsKnowledgeRecords(input)
  });
  return { sourceRegistry, repository, classificationStore, pipeline };
}

test("source registry validates and canonicalises shared source metadata", () => {
  assert.equal(validateSourceDescriptor(source).valid, true);
  const registry = new BrainOsSourceRegistry();
  assert.equal(registry.register({ ...source, languages: ["TA", "en"] }).languages[1], "ta");
  assert.equal(registry.get(source.sourceId).sourceId, source.sourceId);
  assert.throws(() => registry.register({ ...source, licence: "different" }), /different metadata/);
});

test("fingerprint is stable regardless of object key order", () => {
  assert.equal(contentFingerprint({ b: 2, a: 1 }), contentFingerprint({ a: 1, b: 2 }));
});

test("ingestion sends claims to shared E004 classification and reports accepted records", async () => {
  const { pipeline, classificationStore, repository } = setup();
  const result = await pipeline.ingest({ runId: "run-001", sourceId: source.sourceId, records: [record("ta-001")] });
  assert.equal(result.status, "completed");
  assert.equal(result.accepted, 1);
  assert.equal(classificationStore.recordCount, 1);
  assert.equal((await repository.listRecords())[0].recordId, "ta-001");
  assert.equal(classificationStore.getRecord("language:ta-001:claim-1").status, "validated");
});

test("batch checkpoints resume without reprocessing committed records", async () => {
  const { pipeline, classificationStore, repository } = setup();
  const records = [record("ta-001"), record("ta-002"), { ...record("en-003", "tree"), language: "en" }];
  const first = await pipeline.ingest({ runId: "run-resume", sourceId: source.sourceId, records, batchSize: 2 });
  assert.equal(first.status, "paused");
  assert.equal(first.cursor, 2);
  assert.equal(first.accepted, 2);
  const resumed = await pipeline.ingest({ runId: "run-resume", sourceId: source.sourceId, records, batchSize: 2 });
  assert.equal(resumed.status, "completed");
  assert.equal(resumed.accepted, 3);
  assert.equal(classificationStore.recordCount, 3);
  assert.equal((await repository.getRun("run-resume")).cursor, 3);
});

test("same record imported in a new run is idempotently counted as duplicate", async () => {
  const { pipeline, classificationStore } = setup();
  await pipeline.ingest({ runId: "run-a", sourceId: source.sourceId, records: [record("ta-001")] });
  const result = await pipeline.ingest({ runId: "run-b", sourceId: source.sourceId, records: [record("ta-001")] });
  assert.equal(result.duplicates, 1);
  assert.equal(result.accepted, 0);
  assert.equal(classificationStore.recordCount, 1);
});

test("invalid provenance is quarantined and later records continue", async () => {
  const { pipeline, repository } = setup();
  const invalid = { ...record("ta-bad"), provenance: { ...record("ta-bad").provenance, licence: "GPL-3.0" } };
  const result = await pipeline.ingest({ runId: "run-quarantine", sourceId: source.sourceId, records: [invalid, record("ta-good")] });
  assert.equal(result.rejected, 1);
  assert.equal(result.accepted, 1);
  const quarantined = await repository.listQuarantine();
  assert.match(quarantined[0].reason, /licence/);
});

test("registered source type and register must match record provenance", async () => {
  const { pipeline, repository } = setup();
  const badType = { ...record("ta-wrong-type"), provenance: { ...record("ta-wrong-type").provenance, sourceType: "corpus" } };
  const badRegister = { ...record("ta-wrong-register"), register: "classical" };
  const result = await pipeline.ingest({ runId: "run-source-mismatch", sourceId: source.sourceId, records: [badType, badRegister] });
  assert.equal(result.rejected, 2);
  const reasons = (await repository.listQuarantine()).map(item => item.reason);
  assert.ok(reasons.some(reason => /sourceType/.test(reason)));
  assert.ok(reasons.some(reason => /register/.test(reason)));
});

test("conflicting record IDs are quarantined instead of overwriting knowledge", async () => {
  const { pipeline, repository, classificationStore } = setup();
  await pipeline.ingest({ runId: "run-first", sourceId: source.sourceId, records: [record("ta-001")] });
  const result = await pipeline.ingest({ runId: "run-conflict", sourceId: source.sourceId, records: [record("ta-001", "செடி")] });
  assert.equal(result.rejected, 1);
  assert.equal(classificationStore.recordCount, 1);
  assert.match((await repository.listQuarantine())[0].reason, /conflict/);
});

test("a run ID cannot be resumed with changed input", async () => {
  const { pipeline } = setup();
  await pipeline.ingest({ runId: "run-fixed", sourceId: source.sourceId, records: [record("ta-001")], batchSize: 1 });
  await assert.rejects(
    pipeline.ingest({ runId: "run-fixed", sourceId: source.sourceId, records: [record("ta-002")], batchSize: 1 }),
    /different source or input/
  );
});

test("pipeline rejects unregistered sources and invalid batch sizes", async () => {
  const { pipeline } = setup();
  await assert.rejects(pipeline.ingest({ runId: "x", sourceId: "missing", records: [] }), /unregistered source/);
  await assert.rejects(pipeline.ingest({ runId: "x", sourceId: source.sourceId, records: [], batchSize: 0 }), /batchSize/);
});
