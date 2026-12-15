import test from "node:test";
import assert from "node:assert/strict";
import { createEnglishInputRecord } from "../../001/src/english-input.mjs";
import { representEnglishSemantics } from "../src/semantic-representation.mjs";

const receivedAt = "2026-12-15T12:00:00.000Z";
const input = text => createEnglishInputRecord({ text, recordId: "nlci-semantic-test", receivedAt });
const clauses = result => result.sentences.flatMap(s => s.clauses);

test("extracts a bounded subject-predicate-object candidate with exact spans", () => {
  const text = "Alice builds robots.";
  const result = representEnglishSemantics(input(text));
  const clause = clauses(result)[0];
  assert.equal(clause.status, "parsed_candidate");
  assert.equal(clause.mentions[0].text, "Alice");
  assert.equal(clause.event.predicate, "build");
  assert.equal(clause.mentions[1].text, "robots");
  assert.equal(text.slice(clause.event.start, clause.event.end), "builds");
  for (const mention of clause.mentions) assert.equal(text.slice(mention.start, mention.end), mention.text);
});

test("records negation without flipping or deleting the predicate", () => {
  const result = representEnglishSemantics(input("Alice did not send the report."));
  const event = clauses(result)[0].event;
  assert.equal(event.predicate, "send");
  assert.equal(event.polarity, "negative");
  assert.equal(event.tense, "past");
  assert.equal(clauses(result)[0].mentions[0].text, "Alice");
});

test("records modality separately from polarity and tense", () => {
  const event = clauses(representEnglishSemantics(input("The system may fail.")))[0].event;
  assert.equal(event.modality, "may");
  assert.equal(event.polarity, "positive");
  assert.equal(clauses(representEnglishSemantics(input("The system may fail.")))[0].mentions[0].text, "system");
});

test("represents a bounded copular property separately from an event", () => {
  const clause = clauses(representEnglishSemantics(input("The server is unavailable.")))[0];
  assert.equal(clause.event, null);
  assert.equal(clause.property.property, "unavailable");
  assert.equal(clause.property.subjectMentionId, clause.mentions[0].id);
});

test("keeps pronoun references explicitly unresolved", () => {
  const clause = clauses(representEnglishSemantics(input("They build robots.")))[0];
  assert.equal(clause.mentions[0].kind, "pronoun_referent");
  assert.equal(clause.mentions[0].resolution, "unresolved");
});

test("does not invent a predicate for unsupported language", () => {
  const result = representEnglishSemantics(input("The blue one near the old bridge."));
  assert.equal(clauses(result)[0].status, "unparsed_candidate");
  assert.ok(clauses(result)[0].ambiguity.includes("no_supported_predicate_pattern"));
});

test("preserves connective relations as provisional", () => {
  const sentence = representEnglishSemantics(input("Alice builds robots but Bob explores space.")).sentences[0];
  assert.equal(sentence.connectiveRelations[0].relationClass, "contrast");
  assert.equal(sentence.connectiveRelations[0].status, "provisional_candidate");
});

test("uses UTF-16 offsets and exact original source slices", () => {
  const text = "😀 Alice builds robots.";
  const result = representEnglishSemantics(input(text));
  for (const clause of clauses(result)) {
    assert.equal(text.slice(clause.start, clause.end), clause.text);
    for (const mention of clause.mentions ?? []) assert.equal(text.slice(mention.start, mention.end), mention.text);
    if (clause.event) assert.equal(text.slice(clause.event.start, clause.event.end), clause.event.text);
  }
  assert.equal(result.offsetUnit, "utf16_code_units");
});

test("distinguishes explicit future and past auxiliary cues", () => {
  const future = clauses(representEnglishSemantics(input("Alice will build robots.")))[0].event;
  const past = clauses(representEnglishSemantics(input("Alice built robots.")))[0].event;
  assert.equal(future.tense, "future");
  assert.equal(past.tense, "past");
  assert.equal(clauses(representEnglishSemantics(input("Alice will build robots.")))[0].mentions[0].text, "Alice");
});

test("reports missing subject rather than inventing one", () => {
  const clause = clauses(representEnglishSemantics(input("Build robots.")))[0];
  assert.equal(clause.status, "parsed_candidate");
  assert.equal(clause.event.subjectMentionId, null);
  assert.ok(clause.ambiguity.includes("subject_not_identified"));
});

test("is deterministic and deeply immutable", () => {
  const record = input("Alice does not like delays.");
  const a = representEnglishSemantics(record);
  const b = representEnglishSemantics(record);
  assert.deepEqual(a, b);
  assert.equal(Object.isFrozen(a.sentences[0].clauses[0].event), true);
  assert.throws(() => { a.sentences[0].clauses[0].event.polarity = "positive"; }, TypeError);
});

test("rejects tampered source envelopes", () => {
  const record = input("Alice builds robots.");
  assert.throws(() => representEnglishSemantics({ ...record, text: "Bob builds robots." }), /hash/);
});
