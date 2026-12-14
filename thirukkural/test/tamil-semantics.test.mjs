import test from "node:test";
import assert from "node:assert/strict";
import { understandTamilSentence } from "../src/tamil-semantics.mjs";

test("composes an agent-theme reading from an explicit accusative object", () => {
  const result = understandTamilSentence("அவன் புத்தகத்தை படிக்கிறான்");
  assert.equal(result.status, "understood");
  assert.equal(result.semanticRepresentation.predicate, "read");
  assert.equal(result.semanticRepresentation.eventType, "cognition");
  assert.deepEqual(
    result.semanticRepresentation.arguments.map(item => item.role),
    ["agent", "theme"]
  );
  assert.equal(result.semanticRepresentation.arguments[1].evidence, "explicit-accusative-case");
  assert.equal(result.translationAuthorized, false);
});

test("interprets an explicit dative as destination for a motion predicate", () => {
  const result = understandTamilSentence("நான் வீட்டிற்கு செல்கிறேன்");
  assert.equal(result.status, "understood");
  assert.equal(result.semanticRepresentation.predicate, "go");
  assert.equal(result.semanticRepresentation.arguments[1].role, "destination");
});

test("preserves negation and does not force ambiguous tense", () => {
  const result = understandTamilSentence("மரம் வளரவில்லை");
  assert.equal(result.status, "understood");
  assert.equal(result.semanticRepresentation.polarity, "negative");
  assert.equal(result.semanticRepresentation.tense, "past-or-nonpast");
});

test("retains a recognised temporal adjunct in a complete event frame", () => {
  const result = understandTamilSentence("நான் இன்று வீட்டிற்கு செல்கிறேன்");
  assert.equal(result.status, "understood");
  assert.equal(result.semanticRepresentation.predicate, "go");
  assert.deepEqual(result.semanticRepresentation.time.map(item => item.lexicalMeaning), ["today"]);
});

test("unknown classical Kural vocabulary remains unresolved", () => {
  const result = understandTamilSentence("கற்றதனால் ஆய பயனென்கொல் வாலறிவன் நற்றாள் தொழாஅர் எனின்");
  assert.equal(result.status, "partial");
  assert.equal(result.translationAuthorized, false);
  assert.equal(result.unknownTokens.length, 7);
  assert.equal(result.semanticRepresentation.predicate, null);
});

test("does not invent a semantic frame for an unreviewed verb", () => {
  const result = understandTamilSentence("நான் இன்று");
  assert.equal(result.status, "partial");
  assert.ok(result.unresolved.length > 0);
});
