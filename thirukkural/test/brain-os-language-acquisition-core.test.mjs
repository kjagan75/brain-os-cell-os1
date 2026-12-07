import test from "node:test";
import assert from "node:assert/strict";
import { buildLanguageAcquisitionRecords, runLanguageAcquisition } from "../src/brain-os-language-acquisition-core.mjs";
import { analyseTamil } from "../src/tamil-language.mjs";
import { BrainOsSourceRegistry, InMemoryIngestionRepository } from "../../brain-os/learning/ingestion.mjs";

const recordedAt = "2026-12-07T21:00:00.000Z";
const source = {
  sourceId: "fixture:general-language",
  name: "General language acquisition fixture",
  sourceType: "corpus",
  licence: "CC0-1.0",
  uri: "fixture://general-language",
  register: "modern",
  languages: ["en", "ta"]
};
const analyseEnglishFixture = text => ({
  engine: "english-fixture-v1",
  tokens: text.split(/\s+/u).filter(Boolean).map((surface, index) => ({
    position: index + 1,
    surface,
    category: /^[a-z]+$/iu.test(surface) ? "noun" : "unknown",
    english: /^[a-z]+$/iu.test(surface) ? surface : undefined,
    lemma: surface.toLowerCase()
  }))
});

test("one language-neutral acquisition core accepts English and Tamil analyser adapters", () => {
  const english = buildLanguageAcquisitionRecords({
    entries: [{ locator: "en-001", text: "hello world" }],
    source, recordedAt, language: "en", analyse: analyseEnglishFixture
  });
  const tamil = buildLanguageAcquisitionRecords({
    entries: [{ locator: "ta-001", text: "நான் இன்று" }],
    source, recordedAt, language: "ta", analyse: analyseTamil
  });
  assert.equal(english.records.length, 2);
  assert.equal(tamil.records.length, 2);
  assert.ok(english.records.every(record => record.language === "en"));
  assert.ok(tamil.records.every(record => record.language === "ta"));
  assert.ok([...english.records, ...tamil.records].every(record => record.reviewStatus === "candidate"));
});

test("language-neutral core preserves unknown tokens and exact Unicode code-point spans", () => {
  const result = buildLanguageAcquisitionRecords({
    entries: [{ locator: "en-002", text: "hello 🧠 mystery" }],
    source, recordedAt, language: "en",
    analyse: text => ({
      tokens: text.split(/\s+/u).map((surface, position) => ({
        surface, position, category: surface === "mystery" ? "unknown" : "noun",
        english: surface === "mystery" ? undefined : surface
      }))
    })
  });
  const accepted = result.records[0];
  const points = Array.from("hello 🧠 mystery");
  assert.equal(points.slice(accepted.sourceSpan.start, accepted.sourceSpan.end).join(""), "hello");
  assert.ok(result.diagnostics.some(item => item.token === "mystery" && item.status === "unresolved"));
});

test("source language allowlist and language tags are enforced", () => {
  assert.throws(() => buildLanguageAcquisitionRecords({
    entries: [{ locator: "x", text: "hello" }],
    source: { ...source, languages: ["ta"] }, recordedAt,
    language: "en", analyse: analyseEnglishFixture
  }), /source must allow en/);
  assert.throws(() => buildLanguageAcquisitionRecords({
    entries: [{ locator: "x", text: "hello" }],
    source, recordedAt, language: "not_a_language_tag", analyse: analyseEnglishFixture
  }), /valid BCP-47/);
});

test("generic acquisition uses the shared P2 ingestion and classification adapter", async () => {
  const records = new Map();
  const classificationStore = {
    addRecord(record) { records.set(record.id, structuredClone(record)); return structuredClone(record); },
    getRecord(id) { return records.get(id) ?? null; }
  };
  const repository = new InMemoryIngestionRepository();
  const result = await runLanguageAcquisition({
    entries: [{ locator: "en-003", text: "hello world" }],
    source, recordedAt, language: "en", analyse: analyseEnglishFixture,
    runId: "run:general-language-001",
    sourceRegistry: new BrainOsSourceRegistry(),
    repository, classificationStore, batchSize: 10
  });
  assert.equal(result.run.status, "completed");
  assert.equal(result.run.accepted, 2);
  assert.equal((await repository.listRecords()).length, 2);
  assert.ok([...records.values()].every(record => record.status === "hypothesis"));
});
