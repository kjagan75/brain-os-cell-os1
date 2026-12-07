import test from "node:test";
import assert from "node:assert/strict";
import { analyseTamil, translateTamilSentence } from "../src/tamil-language.mjs";

const cases = [
  ["நான் வீட்டிற்கு செல்கிறேன்", "I am going home."],
  ["அவன் புத்தகம் படிக்கிறான்", "He a book is reading."],
  ["அவள் தண்ணீர் குடிக்கிறாள்", "She water is drinking."],
  ["நான் தமிழ் பேசுகிறேன்", "I Tamil am speaking."],
  ["நான் நேற்று சென்றேன்", "I yesterday went."]
];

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

test("handles a supported Tamil question pattern", () => {
  const result = translateTamilSentence("நீங்கள் எங்கே செல்கிறீர்கள்?");
  assert.equal(result.status, "candidate");
  assert.equal(result.translation, "Where are going?");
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
