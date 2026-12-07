import test from "node:test";
import assert from "node:assert/strict";
import { analyseTamil, analyseMorphology, handleLanguageRequest, translateTamilSentence } from "../src/tamil-language.mjs";

test("recognises Tamil words and grammatical categories", () => {
  const result = analyseTamil("நான் புத்தகம் படிக்கிறேன்");
  assert.equal(result.unknownTokens.length, 0);
  assert.equal(result.tokens[0].category, "pronoun");
  assert.equal(result.tokens.at(-1).category, "verb");
});

test("translates supported general Tamil sentence patterns", () => {
  const result = translateTamilSentence("நான் வீட்டிற்கு செல்கிறேன்");
  assert.equal(result.status, "candidate");
  assert.equal(result.translation, "I am going home.");
});


test("translates representative unseen everyday Tamil sentences", () => {
  const examples = [
    ["நான் வீட்டிற்கு செல்கிறேன்", "I am going home."],
    ["அவன் புத்தகம் படிக்கிறான்", "He is reading a book."],
    ["அவள் தண்ணீர் குடிக்கிறாள்", "She is drinking water."],
    ["நான் தமிழ் பேசுகிறேன்", "I am speaking Tamil."],
    ["நான் நேற்று சென்றேன்", "I went yesterday."]
  ];
  for (const [input, expected] of examples) {
    assert.equal(translateTamilSentence(input).translation, expected);
  }
});
test("handles a supported Tamil question pattern", () => {
  const result = translateTamilSentence("நீங்கள் எங்கே செல்கிறீர்கள்?");
  assert.equal(result.status, "candidate");
  assert.equal(result.translation, "Where are you going?");
});

test("does not invent translations for unknown words", () => {
  const result = translateTamilSentence("நான் விண்கலம் இயக்குகிறேன்");
  assert.equal(result.status, "partial");
  assert.deepEqual(result.unknownTokens, ["விண்கலம்", "இயக்குகிறேன்"]);
});

test("returns analysis only for unsupported sentence structures", () => {
  const result = translateTamilSentence("நான் இன்று");
  assert.equal(result.status, "analysis-only");
});

test("supports a known past-tense verb", () => {
  const result = translateTamilSentence("நான் நேற்று சென்றேன்");
  assert.equal(result.status, "candidate");
  assert.match(result.translation, /went/);
});

test("composes Thirukkural 1 from lexical roles and a reusable poetic rule", () => {
  const result = translateTamilSentence("அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.");
  assert.equal(result.status, "candidate");
  assert.equal(result.analysis.length, 7);
  assert.equal(result.semanticRepresentation.relation, "priority");
  assert.equal(result.semanticRepresentation.discourseRelation, "analogy");
  assert.equal(result.naturalTranslation,
    "Just as the letter A is first among all letters, the Primordial One is first in the world.");
});

test("does not mistake the Kural-specific grammar for universal Tamil grammar", () => {
  const result = translateTamilSentence("அகர முதல உலகு");
  assert.equal(result.status, "analysis-only");
});

test("keeps an unknown classical Tamil word explicit", () => {
  const result = translateTamilSentence("அகர அறியாதசொல் உலகு");
  assert.equal(result.status, "partial");
  assert.deepEqual(result.unknownTokens, ["அறியாதசொல்"]);
});

test("analyses known Tamil noun case morphology", () => {
  const result = analyseMorphology("வீட்டிற்கு");
  assert.equal(result.kind, "noun");
  assert.equal(result.grammaticalCase, "dative");
});

test("identifies suffix patterns without inventing unknown word meanings", () => {
  const result = analyseTamil("மரத்திற்கு");
  assert.equal(result.unknownTokens[0], "மரத்திற்கு");
  assert.equal(result.tokens[0].morphology.kind, "noun-inflection-candidate");
  assert.equal(result.tokens[0].morphology.grammaticalCase, "dative");
  assert.match(result.tokens[0].morphology.warning, /not a verified lemma/);
});

test("extracts person and tense from a recognised finite verb", () => {
  const result = analyseMorphology("செல்கிறேன்");
  assert.equal(result.kind, "finite-verb");
  assert.equal(result.tense, "present");
  assert.equal(result.person, "first");
});

test("exposes a structured BRAIN-OS Tamil-to-English request contract", () => {
  const response = handleLanguageRequest({
    task: "translate",
    source_language: "ta",
    target_language: "en",
    text: "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு."
  });
  assert.equal(response.method, "deterministic-lexicon-and-grammar");
  assert.equal(response.model_used, false);
  assert.equal(response.result.status, "candidate");
});

test("rejects unsupported language directions instead of guessing", () => {
  assert.throws(() => handleLanguageRequest({
    task: "translate", source_language: "ta", target_language: "fr", text: "வணக்கம்"
  }), /supports ta-to-en/);
});

test("integrates explicit paradigm morphology into the general Tamil analysis", () => {
  const result = analyseTamil("மரத்திற்கு");
  assert.equal(result.tokens[0].morphologyDetail.lemma, "மரம்");
  assert.equal(result.tokens[0].morphologyDetail.grammaticalCase, "dative");
  assert.equal(result.tokens[0].morphologyDetail.translationAuthorized, false);
});


test("integrates inflected pronoun analysis without fabricating an English translation", () => {
  const result = analyseTamil("என்னை");
  assert.equal(result.tokens[0].morphologyDetail.kind, "pronoun");
  assert.equal(result.tokens[0].morphologyDetail.lemma, "நான்");
  assert.equal(result.tokens[0].morphologyDetail.grammaticalCase, "accusative");
  assert.equal(result.tokens[0].morphologyDetail.translationAuthorized, false);
  assert.deepEqual(result.unknownTokens, ["என்னை"]);
  assert.equal(translateTamilSentence("என்னை").status, "partial");
});
