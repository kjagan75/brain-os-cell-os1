import test from "node:test";
import assert from "node:assert/strict";
import { createEnglishInputRecord } from "../../001/src/english-input.mjs";
import { analyzeEnglishUtterance } from "../src/utterance-structure.mjs";

const receivedAt = "2026-12-15T12:00:00.000Z";
const input = text => createEnglishInputRecord({ text, recordId: "nlci-test-001", receivedAt });

test("segments sentences, respects common abbreviations and decimal points", () => {
  const text = "Dr. Rao paid 3.14 euros. Could you review it? Please send it.";
  const result = analyzeEnglishUtterance(input(text));
  assert.equal(result.sentences.length, 3);
  assert.deepEqual(result.sentences.map(item => item.text), [
    "Dr. Rao paid 3.14 euros.",
    "Could you review it?",
    "Please send it."
  ]);
});

test("does not split at e.g. and i.e. abbreviations", () => {
  const result = analyzeEnglishUtterance(input("Use e.g. this example. That is i.e. an explanation."));
  assert.equal(result.sentences.length, 2);
  assert.equal(result.sentences[0].text, "Use e.g. this example.");
  assert.equal(result.sentences[1].text, "That is i.e. an explanation.");
});

test("classifies explicit questions and common polite requests with rule evidence", () => {
  const result = analyzeEnglishUtterance(input("Where are you going? Could you open the window?"));
  assert.equal(result.sentences[0].utteranceType, "question");
  assert.equal(result.sentences[1].utteranceType, "request");
  assert.ok(result.sentences[0].evidence.includes("terminal_question_mark"));
  assert.ok(result.sentences[1].evidence.includes("polite_request_pattern"));
});

test("recognizes conservative command cues and does not overstate confidence", () => {
  const result = analyzeEnglishUtterance(input("Close the door."));
  assert.equal(result.sentences[0].utteranceType, "command");
  assert.equal(result.sentences[0].confidence, "low");
});

test("leaves structurally ambiguous unpunctuated fragments undetermined", () => {
  const result = analyzeEnglishUtterance(input("The blue one near the old bridge"));
  assert.equal(result.sentences[0].utteranceType, "undetermined");
  assert.equal(result.sentences[0].confidence, "low");
});

test("exposes connective-linked clause candidates and provisional relation labels", () => {
  const text = "I stayed home because it rained.";
  const result = analyzeEnglishUtterance(input(text));
  const sentence = result.sentences[0];
  assert.equal(sentence.clauseCandidates.length, 2);
  assert.deepEqual(sentence.clauseCandidates.map(item => item.text), ["I stayed home", "it rained."]);
  assert.equal(sentence.connectives[0].connective, "because");
  assert.equal(sentence.connectives[0].relationClass, "cause_or_reason");
  assert.equal(sentence.connectives[0].confidence, "provisional");
});

test("preserves exact source spans and UTF-16 offsets with supplementary Unicode", () => {
  const text = "😀 Wait!  Café is open.";
  const result = analyzeEnglishUtterance(input(text));
  for (const sentence of result.sentences) {
    assert.equal(text.slice(sentence.start, sentence.end), sentence.text);
    for (const token of sentence.tokens) {
      assert.equal(text.slice(token.start, token.end), token.text);
    }
  }
  assert.equal(result.offsetUnit, "utf16_code_units");
  assert.equal(result.sentences[0].start, 0);
  assert.equal(result.sentences[0].tokens[0].start, 3);
});

test("keeps deterministic results for identical validated input", () => {
  const record = input("Rain fell, but the match continued.");
  assert.deepEqual(analyzeEnglishUtterance(record), analyzeEnglishUtterance(record));
});

test("returns immutable output structures", () => {
  const result = analyzeEnglishUtterance(input("Please read this and reply."));
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.sentences), true);
  assert.equal(Object.isFrozen(result.sentences[0]), true);
  assert.equal(Object.isFrozen(result.sentences[0].tokens), true);
  assert.equal(Object.isFrozen(result.sentences[0].tokens[0]), true);
});

test("rejects malformed or tampered NLCI-001 envelopes", () => {
  const record = input("Hello.");
  assert.throws(() => analyzeEnglishUtterance({ ...record, text: "Tampered." }), /hash/);
  assert.throws(() => analyzeEnglishUtterance(null), /object/);
});

test("reports connective candidates without claiming complete grammatical clauses", () => {
  const result = analyzeEnglishUtterance(input("I like tea and coffee."));
  const sentence = result.sentences[0];
  assert.equal(sentence.clauseCandidates[1].text, "coffee.");
  assert.equal(sentence.clauseCandidates[1].status, "clause_candidate");
  assert.equal(sentence.connectives[0].relationClass, "addition_or_coordination");
});
