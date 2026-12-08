import test from "node:test";
import assert from "node:assert/strict";
import { KURAL_PHRASE_ANNOTATIONS as data } from "../fixtures/kural-phrase-annotations.mjs";

test("seven live-Qwen Kurals have structured phrase-level candidate annotations", () => {
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.language, "ta");
  assert.equal(data.targetLanguage, "en");
  assert.equal(data.register, "classical");
  assert.deepEqual(data.kurals.map(item => item.number), [1, 2, 3, 6, 7, 8, 9]);
  for (const kural of data.kurals) {
    assert.ok(kural.phrases.length >= 5, `Kural ${kural.number} needs phrase annotations`);
    for (const phrase of kural.phrases) {
      assert.ok(phrase.tamil.trim(), `Kural ${kural.number} phrase needs Tamil source text`);
      assert.ok(phrase.glosses.length > 0, `Kural ${kural.number} phrase needs at least one candidate gloss`);
      assert.ok(phrase.role, `Kural ${kural.number} phrase needs a candidate grammatical/semantic role`);
    }
  }
});

test("annotations retain independent source provenance", () => {
  assert.ok(data.sources.some(source => source.id === "cict-1982" && source.role === "Tamil source text"));
  assert.ok(data.sources.some(source => source.id === "pope-1886"));
  assert.ok(data.sources.some(source => source.id === "drew-lazarus"));
  for (const source of data.sources) assert.match(source.url, /^https:\/\//);
});

test("phrase annotations remain hypotheses pending human Tamil review", () => {
  assert.equal(data.reviewStatus, "candidate_needs_tamil_reviewer");
  assert.equal(data.epistemicStatus, "hypothesis");
  assert.ok(data.kurals.every(kural => kural.phrases.every(phrase =>
    !Object.hasOwn(phrase, "validated") || phrase.validated === false
  )));
});

test("interpretive ambiguity is explicitly preserved instead of silently choosing one reading", () => {
  const ambiguous = data.kurals.flatMap(kural => kural.phrases).filter(phrase => phrase.ambiguity);
  assert.ok(ambiguous.length >= 4);
  assert.ok(ambiguous.some(phrase => phrase.tamil === "அந்தணன்"));
  assert.ok(ambiguous.some(phrase => phrase.tamil === "ஆதி பகவன்"));
});
