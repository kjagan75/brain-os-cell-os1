import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLanguageStructureRecords,
  runLanguageStructureAcquisition
} from "../src/brain-os-language-structure-acquisition.mjs";
import {
  BrainOsSourceRegistry,
  InMemoryIngestionRepository
} from "../../brain-os/learning/ingestion.mjs";

const recordedAt = "2026-12-08T05:00:00.000Z";
const source = {
  sourceId: "fixture:language-structure",
  name: "Language structure acquisition fixture",
  sourceType: "corpus",
  licence: "CC0-1.0",
  uri: "fixture://language-structure",
  register: "modern",
  languages: ["en", "ta"]
};

const englishAnalyser = text => ({
  engine: "english-structure-fixture-v1",
  tokens: [
    { surface: "I", morphology: { kind: "pronoun", lemma: "I", person: "first", number: "singular", confidence: 0.9 } },
    { surface: "walk", morphology: { kind: "finite-verb", lemma: "walk", tense: "present", person: "first", confidence: 0.8 } }
  ],
  grammarRules: [{
    ruleId: "en.basic.svo",
    pattern: "subject-verb-object",
    description: "English declarative clause uses subject before predicate",
    confidence: 0.7
  }]
});

const tamilAnalyser = text => ({
  engine: "tamil-structure-fixture-v1",
  tokens: [
    { surface: "நான்", morphology: { kind: "pronoun", lemma: "நான்", person: "first", number: "singular", confidence: 0.85 } },
    { surface: "செல்கிறேன்", morphology: { kind: "finite-verb", lemma: "செல்", tense: "present", person: "first", number: "singular", confidence: 0.75 } }
  ],
  grammarRules: [{
    ruleId: "ta.basic.sov",
    pattern: "subject-object-verb",
    description: "Tamil declarative clause places the finite verb at the end",
    confidence: 0.72
  }]
});

test("one shared structure-acquisition API accepts English and Tamil analyser adapters", () => {
  const english = buildLanguageStructureRecords({
    entries: [{ locator: "en-structure-001", text: "I walk" }],
    source, recordedAt, language: "en", analyse: englishAnalyser
  });
  const tamil = buildLanguageStructureRecords({
    entries: [{ locator: "ta-structure-001", text: "நான் செல்கிறேன்" }],
    source, recordedAt, language: "ta", analyse: tamilAnalyser
  });
  assert.equal(english.records.length, 3);
  assert.equal(tamil.records.length, 3);
  assert.ok(english.records.some(record => record.unitType === "grammar-rule"));
  assert.ok(tamil.records.some(record => record.unitType === "grammar-rule"));
  assert.ok([...english.records, ...tamil.records].every(record => record.reviewStatus === "candidate"));
});

test("morphology evidence uses Unicode code-point offsets and does not invent missing analysis", () => {
  const result = buildLanguageStructureRecords({
    entries: [{ locator: "unicode-001", text: "🧠 நான்" }],
    source, recordedAt, language: "ta",
    analyse: () => ({
      tokens: [
        { surface: "🧠", morphology: { kind: "symbol", confidence: 0.6 } },
        { surface: "நான்", morphology: { kind: "pronoun", lemma: "நான்", confidence: 0.8 } },
        { surface: "unknown", morphology: { kind: "unknown" } }
      ]
    })
  });
  const pronoun = result.records.find(record => record.surface === "நான்");
  // "நான்" contains four Unicode code points (including combining marks).
  assert.deepEqual(pronoun.sourceSpan, { start: 2, end: 6 });
  assert.ok(result.diagnostics.some(item => item.token === "unknown" && item.status === "unresolved"));
});

test("invalid grammar candidates remain diagnostics and cannot be promoted to validated", () => {
  const result = buildLanguageStructureRecords({
    entries: [{ locator: "grammar-invalid-001", text: "I walk" }],
    source, recordedAt, language: "en",
    analyse: () => ({
      tokens: [],
      grammarRules: [{ ruleId: "incomplete", pattern: "SVO", confidence: "high" }]
    })
  });
  assert.equal(result.records.length, 0);
  assert.ok(result.diagnostics.some(item => item.reason?.includes("explicit confidence")));
});

test("morphology and grammar candidates enter shared P2 ingestion and E004 classification", async () => {
  const classificationRecords = new Map();
  const classificationStore = {
    addRecord(record) {
      if (classificationRecords.has(record.id)) throw new Error("duplicate id");
      classificationRecords.set(record.id, structuredClone(record));
      return structuredClone(record);
    },
    getRecord(id) { return classificationRecords.get(id) ?? null; }
  };
  const repository = new InMemoryIngestionRepository();
  const result = await runLanguageStructureAcquisition({
    entries: [{ locator: "en-persist-001", text: "I walk" }],
    source, recordedAt, language: "en", analyse: englishAnalyser,
    runId: "run:language-structure-001",
    sourceRegistry: new BrainOsSourceRegistry(),
    repository, classificationStore, batchSize: 10
  });
  assert.equal(result.run.status, "completed");
  assert.equal(result.run.accepted, 3);
  const stored = await repository.listRecords();
  assert.equal(stored.length, 3);
  assert.equal(classificationRecords.size, 3);
  assert.ok([...classificationRecords.values()].every(record => record.status === "hypothesis"));
  assert.ok([...classificationRecords.values()].some(record => record.kind === "rule"));
});
