import test from "node:test";
import assert from "node:assert/strict";
import { parseTamilSentence } from "../src/tamil-syntax.mjs";

test("parses a subject, accusative object and past predicate", () => {
  const result = parseTamilSentence("நான் புத்தகத்தை படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.equal(result.wordOrder, "SOV");
  assert.equal(result.roles.subject.surface, "நான்");
  assert.deepEqual(result.roles.directObjects.map(item => item.surface), ["புத்தகத்தை"]);
  assert.equal(result.roles.predicate.surface, "படித்தேன்");
  assert.equal(result.roles.predicate.lemma, "படி");
  assert.equal(result.roles.predicate.tense, "past");
  assert.deepEqual(result.dependencies.map(edge => edge.relation), ["nsubj", "direct-object"]);
  assert.equal(result.translationAuthorized, false);
});

test("parses a dative complement without overclaiming its semantic role", () => {
  const result = parseTamilSentence("நான் வீட்டிற்கு செல்கிறேன்");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.dativeComplements[0].surface, "வீட்டிற்கு");
  assert.equal(result.dependencies[1].relation, "dative-complement");
});

test("parses a present-tense subject-object-predicate sentence", () => {
  const result = parseTamilSentence("அவன் புத்தகத்தை படிக்கிறான்");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.subject.surface, "அவன்");
  assert.equal(result.roles.directObjects[0].surface, "புத்தகத்தை");
  assert.equal(result.roles.predicate.tense, "present");
});

test("returns partial output for unknown vocabulary", () => {
  const result = parseTamilSentence("நான் விண்கலம் படித்தேன்");
  assert.equal(result.status, "partial");
  assert.deepEqual(result.unknownTokens, ["விண்கலம்"]);
  assert.equal(result.translationAuthorized, false);
});

test("does not force a parse when the predicate is not final", () => {
  const result = parseTamilSentence("நான் படித்தேன் புத்தகத்தை");
  assert.equal(result.status, "analysis-only");
  assert.match(result.unresolved[0], /final predicate/);
});

test("does not infer an object role from an unverified case candidate", () => {
  const result = parseTamilSentence("நான் மாணவர்களுக்கு படித்தேன்");
  assert.equal(result.status, "partial");
  assert.deepEqual(result.unknownTokens, ["மாணவர்களுக்கு"]);
  assert.equal(result.tokens[1].morphologyDetail.kind, "noun-inflection-candidate");
  assert.deepEqual(result.dependencies, []);
});

test("accepts a pronoun with explicit nominative morphology", () => {
  const result = parseTamilSentence("நான் புத்தகத்தை படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.subject.surface, "நான்");
  assert.equal(result.roles.subject.lemma, "நான்");
  assert.equal(result.translationAuthorized, false);
});

test("attaches a demonstrative determiner to its case-marked noun", () => {
  const result = parseTamilSentence("நான் இந்த புத்தகத்தை படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.directObjects[0].surface, "புத்தகத்தை");
  assert.deepEqual(result.roles.directObjects[0].modifiers, [
    { surface: "இந்த", kind: "determiner", english: "this" }
  ]);
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "இந்த").relation,
    "det"
  );
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "இந்த").head,
    "புத்தகத்தை"
  );
});

test("does not attach a demonstrative without a recognised noun head", () => {
  const result = parseTamilSentence("நான் இந்த படித்தேன்");
  assert.equal(result.status, "partial");
  assert.ok(result.unresolved.some(message => message.includes("noun phrase head")));
  assert.equal(result.translationAuthorized, false);
});

test("attaches a recognised adjective to a following case-marked noun", () => {
  const result = parseTamilSentence("நான் புதிய புத்தகத்தை படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.deepEqual(result.roles.directObjects[0].modifiers, [
    { surface: "புதிய", kind: "adjective", english: "new" }
  ]);
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "புதிய").relation,
    "amod"
  );
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "புதிய").head,
    "புத்தகத்தை"
  );
});

test("attaches an explicit genitive possessor to its following noun", () => {
  const result = parseTamilSentence("நான் ராமனுடைய புத்தகத்தை படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.deepEqual(result.roles.directObjects[0].modifiers, [
    { surface: "ராமனுடைய", kind: "possessive", english: "Raman's" }
  ]);
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "ராமனுடைய").relation,
    "nmod:poss"
  );
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "ராமனுடைய").head,
    "புத்தகத்தை"
  );
});

test("combines determiner, adjective and genitive modifier in a noun phrase", () => {
  const result = parseTamilSentence("நான் அந்த புதிய ராமனுடைய புத்தகத்தை படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.deepEqual(
    result.roles.directObjects[0].modifiers.map(item => item.kind),
    ["determiner", "adjective", "possessive"]
  );
  assert.equal(result.translationAuthorized, false);
});

test("builds separate noun phrases for an object and a locative complement", () => {
  const result = parseTamilSentence("நான் புதிய புத்தகத்தை பெரிய வீட்டில் படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.equal(result.nounPhrases.length, 3);
  assert.deepEqual(
    result.nounPhrases.map(phrase => phrase.head),
    ["நான்", "புத்தகத்தை", "வீட்டில்"]
  );
  assert.deepEqual(
    result.nounPhrases[1].modifiers.map(item => item.surface),
    ["புதிய"]
  );
  assert.deepEqual(
    result.nounPhrases[2].modifiers.map(item => item.surface),
    ["பெரிய"]
  );
  assert.equal(result.roles.directObjects[0].surface, "புத்தகத்தை");
  assert.equal(result.roles.locativeComplements[0].surface, "வீட்டில்");
  assert.equal(result.translationAuthorized, false);
});

test("does not let an earlier modifier cross the next noun phrase boundary", () => {
  const result = parseTamilSentence("நான் புதிய புத்தகத்தை பழைய வீட்டில் படித்தேன்");
  assert.equal(result.status, "parsed");
  assert.deepEqual(
    result.nounPhrases.map(phrase => phrase.modifiers.map(item => item.surface)),
    [[], ["புதிய"], ["பழைய"]]
  );
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "புதிய").head,
    "புத்தகத்தை"
  );
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "பழைய").head,
    "வீட்டில்"
  );
});

test("parses an explicitly nominative lexical noun as the subject", () => {
  const result = parseTamilSentence("மரம் வளர்கிறது");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.subject.surface, "மரம்");
  assert.equal(result.roles.subject.lemma, "மரம்");
  assert.equal(result.roles.predicate.surface, "வளர்கிறது");
  assert.equal(result.nounPhrases[0].grammaticalCase, "nominative");
  assert.equal(result.dependencies[0].relation, "nsubj");
  assert.match(result.dependencies[0].evidence, /nominative noun subject/);
  assert.equal(result.translationAuthorized, false);
});

test("checks explicit third-person singular neuter subject–predicate agreement", () => {
  const result = parseTamilSentence("மரம் வளர்கிறது");
  assert.equal(result.status, "parsed");
  assert.equal(result.agreement.status, "matched");
  assert.deepEqual(result.agreement.checks.map(item => item.feature), [
    "person", "number", "gender"
  ]);
  assert.equal(result.roles.subject.gender, "neuter");
  assert.equal(result.roles.predicate.gender, "neuter");
});

test("flags an explicit gender disagreement without inventing a translation", () => {
  const result = parseTamilSentence("மரம் வளர்கிறான்");
  assert.equal(result.status, "partial");
  assert.equal(result.agreement.status, "mismatch");
  assert.ok(result.unresolved.some(item => item.includes("agreement")));
  assert.equal(result.translationAuthorized, false);
});

test("checks matching masculine pronoun and predicate features", () => {
  const result = parseTamilSentence("அவன் வளர்கிறான்");
  assert.equal(result.status, "parsed");
  assert.equal(result.agreement.status, "matched");
  assert.equal(result.roles.subject.gender, "masculine");
});

test("attaches an adjective to an explicitly nominative subject", () => {
  const result = parseTamilSentence("புதிய மரம் வளர்கிறது");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.subject.surface, "மரம்");
  assert.deepEqual(result.roles.subject.modifiers, [
    { surface: "புதிய", kind: "adjective", english: "new" }
  ]);
  assert.equal(result.nounPhrases[0].head, "மரம்");
  assert.deepEqual(result.nounPhrases[0].modifiers.map(item => item.surface), ["புதிய"]);
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "புதிய").relation,
    "amod"
  );
  assert.equal(
    result.dependencies.find(edge => edge.dependent === "புதிய").head,
    "மரம்"
  );
  assert.equal(result.translationAuthorized, false);
});

test("attaches a demonstrative and adjective to a nominative subject", () => {
  const result = parseTamilSentence("இந்த புதிய மரம் வளர்கிறது");
  assert.equal(result.status, "parsed");
  assert.deepEqual(
    result.roles.subject.modifiers.map(item => item.kind),
    ["determiner", "adjective"]
  );
  assert.deepEqual(
    result.nounPhrases[0].modifiers.map(item => item.surface),
    ["இந்த", "புதிய"]
  );
});

test("does not attach a subject modifier across the next noun phrase boundary", () => {
  const result = parseTamilSentence("நான் புத்தகத்தை புதிய படித்தேன்");
  assert.equal(result.status, "partial");
  assert.ok(result.unresolved.some(item => item.includes("noun phrase head")));
  assert.equal(result.translationAuthorized, false);
});


test("parses an explicitly listed finite negative predicate", () => {
  const result = parseTamilSentence("நான் புத்தகத்தை படிக்கவில்லை");
  assert.equal(result.status, "parsed");
  assert.equal(result.roles.subject.surface, "நான்");
  assert.equal(result.roles.directObjects[0].surface, "புத்தகத்தை");
  assert.equal(result.roles.predicate.surface, "படிக்கவில்லை");
  assert.equal(result.roles.predicate.lemma, "படி");
  assert.equal(result.roles.predicate.polarity, "negative");
  assert.equal(result.roles.predicate.tense, "past-or-nonpast");
  assert.equal(result.translationAuthorized, false);
});

test("keeps explicitly listed negative predicates distinct from positive forms", () => {
  const negative = parseTamilSentence("அவன் வளரவில்லை");
  const positive = parseTamilSentence("அவன் வளர்கிறான்");
  assert.equal(negative.status, "parsed");
  assert.equal(negative.roles.predicate.polarity, "negative");
  assert.equal(positive.status, "parsed");
  assert.equal(positive.roles.predicate.polarity, "positive");
  assert.equal(negative.translationAuthorized, false);
  assert.equal(positive.translationAuthorized, false);
});


test("does not generalise finite negation beyond explicitly listed forms", () => {
  const result = parseTamilSentence("நான் புத்தகத்தை படிக்கமாட்டேன்");
  assert.equal(result.status, "partial");
  assert.deepEqual(result.unknownTokens, ["படிக்கமாட்டேன்"]);
  assert.equal(result.translationAuthorized, false);
});
