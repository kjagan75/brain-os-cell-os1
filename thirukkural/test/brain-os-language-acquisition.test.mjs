import test from "node:test";
import assert from "node:assert/strict";
import { buildTamilAcquisitionRecords, runTamilAcquisition } from "../src/brain-os-language-acquisition.mjs";
import { BrainOsSourceRegistry, InMemoryIngestionRepository } from "../../brain-os/learning/ingestion.mjs";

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
