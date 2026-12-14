import test from "node:test";
import assert from "node:assert/strict";
import {
  normaliseAlignmentRecord,
  normaliseLanguageRecord,
  validateAlignmentRecord,
  validateLanguageRecord
} from "../src/language-learning-record.mjs";

const provenance = {
  sourceId: "fixture:reviewed-seed",
  sourceType: "test-fixture",
  locator: "fixture-001",
  licence: "CC0-1.0",
  recordedAt: "2026-12-07T18:00:00.000Z"
};

const tamilWord = {
  schemaVersion: 1,
  recordId: "ta:lexeme:maram",
  language: "ta",
  unitType: "lexeme",
  register: "modern",
  surface: " மரம் ",
  normalised: "மரம்",
  lemma: "மரம்",
  claims: [{
    claimId: "ta:maram:gloss:tree",
    type: "gloss",
    value: "tree",
    confidence: 0.95,
    evidenceRefs: ["fixture:reviewed-seed#maram"]
  }],
  provenance,
  reviewStatus: "reviewed"
};

const alignedPair = {
  schemaVersion: 1,
  alignmentId: "align:ta-en:maram-tree",
  sourceLanguage: "ta",
  targetLanguage: "en",
  relationType: "translation",
  context: "basic vocabulary",
  source: {
    recordId: "ta:lexeme:maram",
    language: "ta",
    text: "மரம்",
    span: { start: 0, end: 3 }
  },
  target: {
    recordId: "en:lexeme:tree",
    language: "en",
    text: "tree",
    span: { start: 0, end: 4 }
  },
  confidence: 0.95,
  provenance,
  reviewStatus: "reviewed"
};

test("accepts a structurally valid Tamil language record", () => {
  assert.deepEqual(validateLanguageRecord(tamilWord), { valid: true, errors: [] });
});

test("normalises surface whitespace and Unicode NFC without inventing claims", () => {
  const result = normaliseLanguageRecord(tamilWord);
  assert.equal(result.surface, "மரம்");
  assert.equal(result.normalised, "மரம்");
  assert.equal(result.claims[0].value, "tree");
  assert.equal(result.language, "ta");
});

test("rejects a language record with missing provenance and invalid confidence", () => {
  const invalid = {
    ...tamilWord,
    provenance: { sourceId: "missing-fields" },
    claims: [{ ...tamilWord.claims[0], confidence: 1.5 }]
  };
  const result = validateLanguageRecord(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("provenance.licence")));
  assert.ok(result.errors.some(error => error.includes("confidence")));
});

test("accepts a directional Tamil-to-English alignment", () => {
  assert.deepEqual(validateAlignmentRecord(alignedPair), { valid: true, errors: [] });
  assert.equal(normaliseAlignmentRecord(alignedPair).target.text, "tree");
});

test("rejects same-language alignments and invalid character spans", () => {
  const invalid = {
    ...alignedPair,
    targetLanguage: "ta",
    target: { ...alignedPair.target, language: "ta", span: { start: 4, end: 4 } }
  };
  const result = validateAlignmentRecord(invalid);
  assert.equal(result.valid, false);
  assert.ok(result.errors.includes("sourceLanguage and targetLanguage must differ"));
  assert.ok(result.errors.some(error => error.includes("span")));
});

test("does not mutate caller-owned records", () => {
  const original = structuredClone(tamilWord);
  normaliseLanguageRecord(tamilWord);
  assert.deepEqual(tamilWord, original);
});

import { toBrainOsKnowledgeRecords } from "../src/brain-os-knowledge-adapter.mjs";

test("accepts future BCP-47 languages without adding a language-specific engine", () => {
  const hindi = {
    ...tamilWord,
    recordId: "hi-IN:lexeme:ped",
    language: "hi-IN",
    surface: " पेड़ ",
    normalised: "पेड़",
    lemma: "पेड़"
  };
  const result = normaliseLanguageRecord(hindi);
  assert.equal(result.language, "hi-IN");
  assert.equal(result.normalised, "पेड़");
});

test("adapts language claims into the shared E004.2B classification contract", () => {
  const [knowledge] = toBrainOsKnowledgeRecords(tamilWord);
  assert.equal(knowledge.id, "language:ta:lexeme:maram:ta:maram:gloss:tree");
  assert.equal(knowledge.kind, "concept");
  assert.equal(knowledge.status, "hypothesis");
  assert.equal(knowledge.confidence, 0.95);
  assert.ok(knowledge.tags.includes("language:ta"));
  assert.ok(knowledge.tags.includes("licence:CC0-1.0"));
  assert.deepEqual(knowledge.evidenceRefs, ["fixture:reviewed-seed#maram"]);
  assert.equal(knowledge.provenance.sourceType, "imported_knowledge");
});

test("only explicitly approved claims with evidence become validated E004 knowledge", () => {
  const approved = {
    ...tamilWord,
    reviewStatus: "approved"
  };
  const [knowledge] = toBrainOsKnowledgeRecords(approved);
  assert.equal(knowledge.status, "validated");
});

test("rejects malformed BCP-47 tags and requires provenance timestamp", () => {
  assert.equal(validateLanguageRecord({ ...tamilWord, language: "not_a_language" }).valid, false);
  assert.equal(validateLanguageRecord({
    ...tamilWord,
    provenance: { ...provenance, recordedAt: undefined }
  }).valid, false);
});

test("returns validation errors for malformed alignment language tags", () => {
  const invalid = {
    ...alignedPair,
    sourceLanguage: "not_a_language"
  };
  assert.equal(validateAlignmentRecord(invalid).valid, false);
});

test("canonicalises alignment language tags consistently across both sides", () => {
  const mixedCase = {
    ...alignedPair,
    sourceLanguage: "TA",
    targetLanguage: "EN-us",
    source: { ...alignedPair.source, language: "ta" },
    target: { ...alignedPair.target, language: "en-US" }
  };
  const result = normaliseAlignmentRecord(mixedCase);
  assert.equal(result.sourceLanguage, "ta");
  assert.equal(result.source.language, "ta");
  assert.equal(result.targetLanguage, "en-US");
  assert.equal(result.target.language, "en-US");
});

test("rejects malformed provenance timestamps", () => {
  const invalid = {
    ...tamilWord,
    provenance: { ...provenance, recordedAt: "2026-99-99T25:61:00Z" }
  };
  assert.equal(validateLanguageRecord(invalid).valid, false);
});

test("rejects alignment spans beyond Unicode code-point length", () => {
  const invalid = {
    ...alignedPair,
    source: { ...alignedPair.source, span: { start: 0, end: 99 } }
  };
  assert.equal(validateAlignmentRecord(invalid).valid, false);
});
