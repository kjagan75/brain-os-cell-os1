import test from "node:test";
import assert from "node:assert/strict";
import { analyseTamilMorphology, getTamilNounParadigm, getTamilPronounParadigm } from "../src/tamil-morphology.mjs";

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


test("recognises reviewed plural forms and their grammatical cases", () => {
  const cases = [
    ["மரங்கள்", "மரம்", "nominative"],
    ["மரங்களை", "மரம்", "accusative"],
    ["மரங்களுக்கு", "மரம்", "dative"],
    ["மரங்களில்", "மரம்", "locative"],
    ["மரங்களால்", "மரம்", "instrumental"],
    ["மரங்களின்", "மரம்", "genitive"],
    ["மரங்களிலிருந்து", "மரம்", "ablative"],
    ["வீடுகள்", "வீடு", "nominative"],
    ["வீடுகளுக்கு", "வீடு", "dative"],
    ["புத்தகங்கள்", "புத்தகம்", "nominative"],
    ["புத்தகங்களில்", "புத்தகம்", "locative"]
  ];
  for (const [surface, lemma, grammaticalCase] of cases) {
    const result = analyseTamilMorphology(surface);
    assert.equal(result.kind, "noun", surface);
    assert.equal(result.lemma, lemma, surface);
    assert.equal(result.number, "plural", surface);
    assert.equal(result.grammaticalCase, grammaticalCase, surface);
    assert.equal(result.translationAuthorized, false, surface);
    assert.equal(result.confidence, "explicit-paradigm-entry", surface);
  }
});

test("exposes reviewed plural forms without mutating the paradigm", () => {
  const paradigm = getTamilNounParadigm("வீடு");
  assert.equal(paradigm.pluralForms["வீடுகள்"], "nominative");
  paradigm.pluralForms["வீடுகள்"] = "corrupted";
  assert.equal(getTamilNounParadigm("வீடு").pluralForms["வீடுகள்"], "nominative");
});


test("recognises first-, second- and third-person pronoun inflections", () => {
  const cases = [
    ["நான்", "நான்", "first", "singular", "nominative"],
    ["என்னை", "நான்", "first", "singular", "accusative"],
    ["எனக்கு", "நான்", "first", "singular", "dative"],
    ["என்னால்", "நான்", "first", "singular", "instrumental"],
    ["நாங்கள்", "நாங்கள்", "first", "plural-exclusive", "nominative"],
    ["எங்களுக்கு", "நாங்கள்", "first", "plural-exclusive", "dative"],
    ["நீ", "நீ", "second", "singular", "nominative"],
    ["உன்னை", "நீ", "second", "singular", "accusative"],
    ["உங்களுக்கு", "நீங்கள்", "second", "plural-or-honorific", "dative"],
    ["அவன்", "அவன்", "third", "singular", "nominative"],
    ["அவனை", "அவன்", "third", "singular", "accusative"],
    ["அவனுக்கு", "அவன்", "third", "singular", "dative"],
    ["அவளிடம்", "அவள்", "third", "singular", "locative"],
    ["அவர்களால்", "அவர்கள்", "third", "plural-or-honorific", "instrumental"]
  ];
  for (const [surface, lemma, person, number, grammaticalCase] of cases) {
    const result = analyseTamilMorphology(surface);
    assert.equal(result.kind, "pronoun", surface);
    assert.equal(result.lemma, lemma, surface);
    assert.equal(result.person, person, surface);
    assert.equal(result.number, number, surface);
    assert.equal(result.grammaticalCase, grammaticalCase, surface);
    assert.equal(result.confidence, "explicit-pronoun-paradigm", surface);
    assert.equal(result.translationAuthorized, false, surface);
  }
});

test("exposes a defensive copy of pronoun paradigms", () => {
  const paradigm = getTamilPronounParadigm("அவன்");
  assert.equal(paradigm.forms["அவனை"], "accusative");
  paradigm.forms["அவனை"] = "corrupted";
  assert.equal(getTamilPronounParadigm("அவன்").forms["அவனை"], "accusative");
  assert.equal(getTamilPronounParadigm("unknown"), null);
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

test("recognises explicit demonstrative and interrogative pronoun forms", () => {
  const cases = [
    ["இவன்", "இவன்", "demonstrative-pronoun", "nominative"],
    ["இவனை", "இவன்", "demonstrative-pronoun", "accusative"],
    ["இவளுக்கு", "இவள்", "demonstrative-pronoun", "dative"],
    ["இது", "இது", "demonstrative-pronoun", "nominative"],
    ["இதனால்", "இது", "demonstrative-pronoun", "instrumental"],
    ["இவற்றில்", "இவை", "demonstrative-pronoun", "locative"],
    ["யார்", "யார்", "interrogative-pronoun", "nominative"],
    ["யாருக்கு", "யார்", "interrogative-pronoun", "dative"],
    ["எதை", "எது", "interrogative-pronoun", "accusative"],
    ["எவற்றால்", "எவை", "interrogative-pronoun", "instrumental"]
  ];
  for (const [surface, lemma, kind, grammaticalCase] of cases) {
    const result = analyseTamilMorphology(surface);
    assert.equal(result.kind, kind, surface);
    assert.equal(result.lemma, lemma, surface);
    assert.equal(result.grammaticalCase, grammaticalCase, surface);
    assert.equal(result.confidence, "explicit-reference-pronoun-paradigm", surface);
    assert.equal(result.translationAuthorized, false, surface);
  }
});

test("does not classify demonstrative determiners as pronouns", () => {
  assert.equal(analyseTamilMorphology("இந்த").kind, "unanalysed");
  assert.equal(analyseTamilMorphology("அந்த").kind, "unanalysed");
});

test("recognises explicit singular and plural-or-honorific reflexive forms", () => {
  const cases = [
    ["தான்", "தான்", "singular", "nominative"],
    ["தன்னை", "தான்", "singular", "accusative"],
    ["தனக்கு", "தான்", "singular", "dative"],
    ["தன்னால்", "தான்", "singular", "instrumental"],
    ["தன்னுடைய", "தான்", "singular", "genitive"],
    ["தம்மை", "தாம்", "plural-or-honorific", "accusative"],
    ["தமக்கு", "தாம்", "plural-or-honorific", "dative"],
    ["தம்முடன்", "தாம்", "plural-or-honorific", "comitative"]
  ];
  for (const [surface, lemma, number, grammaticalCase] of cases) {
    const result = analyseTamilMorphology(surface);
    assert.equal(result.kind, "reflexive-pronoun-candidate", surface);
    assert.equal(result.lemma, lemma, surface);
    assert.equal(result.number, number, surface);
    assert.equal(result.grammaticalCase, grammaticalCase, surface);
    assert.equal(result.confidence, "explicit-reflexive-form", surface);
    assert.equal(result.translationAuthorized, false, surface);
  }
});

test("recognises common future and additional past verb endings as candidates", () => {
  const cases = [
    ["படிப்பேன்", "future", "first", "singular", "simple"],
    ["படிப்பாய்", "future", "second", "singular", "simple"],
    ["படிப்பான்", "future", "third", "singular", "simple"],
    ["படிப்போம்", "future", "first", "plural", "simple"],
    ["செல்வேன்", "future", "first", "singular", "simple"],
    ["செல்வார்கள்", "future", "third", "plural", "simple"],
    ["படித்தோம்", "past", "first", "plural", "completed"],
    ["படித்தார்கள்", "past", "third", "plural", "completed"],
    ["சென்றேன்", "past", "first", "singular", "completed"]
  ];
  for (const [surface, tense, person, number, aspect] of cases) {
    const result = analyseTamilMorphology(surface);
    assert.equal(result.kind, "finite-verb-candidate", surface);
    assert.equal(result.tense, tense, surface);
    assert.equal(result.person, person, surface);
    assert.equal(result.number, number, surface);
    assert.equal(result.aspect, aspect, surface);
    assert.equal(result.translationAuthorized, false, surface);
    assert.equal(result.confidence, "suffix-pattern-only", surface);
  }
});
