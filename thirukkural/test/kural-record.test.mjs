import test from "node:test";
import assert from "node:assert/strict";
import { normalizeKuralRecord } from "../src/kural-record.mjs";

const valid = () => ({
  schemaVersion: 1, id: "TK-0001", number: 1, book: "aram", chapter: 1,
  sourceText: { tamil: "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.", editionId: "seed-fixture-unverified", locator: "Kural 1", rightsStatus: "verify-edition-before-release" },
  tokens: [
    { position: 1, surface: "அகர", glossCandidates: ["அகரம்; the letter A / first letter"] },
    { position: 2, surface: "முதல", glossCandidates: ["first; foremost"] },
    { position: 3, surface: "எழுத்தெல்லாம்", glossCandidates: ["all letters"] },
    { position: 4, surface: "ஆதி", glossCandidates: ["primordial; first; origin"] },
    { position: 5, surface: "பகவன்", glossCandidates: ["the revered one; Bhagavan"] },
    { position: 6, surface: "முதற்றே", glossCandidates: ["is first; is primary"] },
    { position: 7, surface: "உலகு", glossCandidates: ["world"] }
  ],
  translations: {
    literal: { text: "As the letter A is first among all letters, so the primordial Bhagavan is first in the world.", status: "candidate", author: "BRAIN-OS seed draft", confidence: 0.55, evidenceRefs: ["seed-fixture-unverified"] },
    contextual: { text: "Just as A stands at the beginning of the alphabet, the primordial source is presented as first in the world.", status: "candidate", author: "BRAIN-OS seed draft", confidence: 0.5, evidenceRefs: ["seed-fixture-unverified"] }
  },
  explanation: { plainEnglish: { text: "The couplet compares the first letter of the alphabet with a first principle or origin associated with the world.", status: "candidate", author: "BRAIN-OS seed draft", confidence: 0.5, evidenceRefs: ["seed-fixture-unverified"] } },
  interpretations: [
    { text: "The verse may be read as an analogy about beginnings and foundational principles.", perspective: "general philosophical reading; provisional", status: "candidate", author: "BRAIN-OS seed draft", confidence: 0.4, evidenceRefs: ["seed-fixture-unverified"] }
  ],
  modernApplications: [
    { text: "When explaining a complex system, begin by identifying the foundational principle on which later parts depend.", attribution: "illustrative_application", status: "candidate", author: "BRAIN-OS seed draft", confidence: 0.35, evidenceRefs: ["seed-fixture-unverified"] }
  ],
  provenance: [
    { id: "seed-fixture-unverified", sourceType: "generated", description: "Initial development fixture; not a verified critical edition or scholarly translation.", locator: "thirukkural/test/kural-record.test.mjs", rightsStatus: "original draft text; source edition still to be verified" }
  ],
  review: { status: "draft", reviewers: [], reviewedAt: null }
});

test("normalizes a layered Kural record and preserves Tamil text", () => {
  const input = valid();
  const result = normalizeKuralRecord(input);
  assert.equal(result.sourceText.tamil, input.sourceText.tamil);
  assert.equal(result.translations.literal.status, "candidate");
  assert.notEqual(result.translations.literal.text, result.explanation.plainEnglish.text);
  assert.equal(result.modernApplications[0].attribution, "illustrative_application");
});

test("rejects a missing provenance trail", () => {
  const input = valid();
  input.provenance = [];
  assert.throws(() => normalizeKuralRecord(input), /provenance must be a non-empty array/);
});

test("rejects promotion without evidence", () => {
  const input = valid();
  input.translations.contextual.status = "validated";
  input.translations.contextual.evidenceRefs = [];
  assert.throws(() => normalizeKuralRecord(input), /requires evidence before review/);
});

test("rejects duplicate token positions", () => {
  const input = valid();
  input.tokens[1].position = input.tokens[0].position;
  assert.throws(() => normalizeKuralRecord(input), /token positions must be unique/);
});

test("rejects a modern example presented as original authorial meaning", () => {
  const input = valid();
  input.modernApplications[0].attribution = "original_authorial_intent";
  assert.throws(() => normalizeKuralRecord(input), /must be labelled illustrative_application/);
});

test("rejects an approved record without human reviewers", () => {
  const input = valid();
  input.review.status = "approved";
  assert.throws(() => normalizeKuralRecord(input), /approved record requires reviewers/);
});
