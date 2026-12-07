import test from "node:test";
import assert from "node:assert/strict";
import { analyseTamilMorphology, getTamilNounParadigm } from "../src/tamil-morphology.mjs";

test("analyses the explicit மரம் noun paradigm", () => {
  const cases = [
    ["மரம்", "nominative"],
    ["மரத்தை", "accusative"],
    ["மரத்திற்கு", "dative"],
    ["மரத்தில்", "locative"],
    ["மரத்தால்", "instrumental"],
    ["மரத்தின்", "genitive"],
    ["மரத்திலிருந்து", "ablative"]
  ];
  for (const [surface, grammaticalCase] of cases) {
    const result = analyseTamilMorphology(surface);
    assert.equal(result.kind, "noun");
    assert.equal(result.lemma, "மரம்");
    assert.equal(result.grammaticalCase, grammaticalCase);
    assert.equal(result.confidence, "explicit-paradigm-entry");
  }
});

test("analyses the explicit வீடு paradigm with stem alternation", () => {
  const result = analyseTamilMorphology("வீட்டிற்கு");
  assert.equal(result.lemma, "வீடு");
  assert.equal(result.grammaticalCase, "dative");
});

test("analyses the explicit புத்தகம் paradigm", () => {
  const result = analyseTamilMorphology("புத்தகத்தில்");
  assert.equal(result.lemma, "புத்தகம்");
  assert.equal(result.grammaticalCase, "locative");
});

test("analyses the explicit தமிழ் paradigm", () => {
  const result = analyseTamilMorphology("தமிழிலிருந்து");
  assert.equal(result.lemma, "தமிழ்");
  assert.equal(result.grammaticalCase, "ablative");
});

test("returns only a candidate for an unknown noun with a case suffix", () => {
  const result = analyseTamilMorphology("மாணவர்களுக்கு");
  assert.equal(result.kind, "noun-inflection-candidate");
  assert.equal(result.grammaticalCase, "dative");
  assert.equal(result.translationAuthorized, false);
  assert.match(result.warning, /not verified/);
});

test("extracts grammatical features from a recognised verb ending without guessing its meaning", () => {
  const result = analyseTamilMorphology("படிக்கிறேன்");
  assert.equal(result.kind, "finite-verb-candidate");
  assert.equal(result.tense, "present");
  assert.equal(result.person, "first");
  assert.equal(result.number, "singular");
  assert.equal(result.aspect, "progressive");
  assert.equal(result.translationAuthorized, false);
});

test("preserves an unknown word without fabricating morphology", () => {
  const result = analyseTamilMorphology("விண்கலம்");
  assert.equal(result.kind, "unanalysed");
  assert.equal(result.confidence, "none");
});

test("returns a defensive copy of noun paradigm data", () => {
  const first = getTamilNounParadigm("மரம்");
  first.forms["மரம்"] = "corrupted";
  const second = getTamilNounParadigm("மரம்");
  assert.equal(second.forms["மரம்"], "nominative");
});
