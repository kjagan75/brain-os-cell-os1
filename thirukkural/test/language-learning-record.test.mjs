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
  licence: "CC0-1.0"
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
