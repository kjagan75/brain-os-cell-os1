import test from "node:test";
import assert from "node:assert/strict";
import { createEnglishInputRecord } from "../../001/src/english-input.mjs";
import { representEnglishSemantics } from "../../003/src/semantic-representation.mjs";
import { KnowledgeClassification } from "../../../e0042b/src/knowledge-classification.mjs";
import { groundEnglishSemantics } from "../src/knowledge-grounding.mjs";

const receivedAt = "2026-12-15T12:00:00.000Z";
const input = text => createEnglishInputRecord({ text, recordId: "nlci-004-test", receivedAt });
const provenance = {
  sourceType: "user_input", sourceRef: "test-source",
  recordedAt: receivedAt
};
const record = (id, content, overrides = {}) => ({
  id, content, kind: "entity", status: "observed", confidence: 0.8,
  tags: [], provenance, evidenceRefs: ["evidence:" + id], ...overrides
});
const analyze = (text, records, options) => {
  const semantic = representEnglishSemantics(input(text));
  const knowledge = new KnowledgeClassification({ records });
  return { result: groundEnglishSemantics(semantic, knowledge, options), knowledge, semantic };
};
const mentionResults = result => result.sentences.flatMap(sentence =>
  sentence.clauses.flatMap(clause => clause.mentions)
);

test("grounds an exact phrase as a candidate and preserves evidence provenance", () => {
  const { result } = analyze("Alice builds robots.", [record("alice", "Alice")]);
  const match = mentionResults(result)[0];
  assert.equal(match.status, "candidate_match");
  assert.equal(match.candidates[0].knowledgeId, "alice");
  assert.equal(match.candidates[0].matchMethod, "exact_token_phrase");
  assert.deepEqual(match.candidates[0].evidenceRefs, ["evidence:alice"]);
  assert.equal(match.candidates[0].provenance.sourceRef, "test-source");
});

test("uses transparent partial token coverage, not a probability", () => {
  const { result } = analyze("New York builds robots.", [record("new-city", "New City")]);
  const match = mentionResults(result)[0];
  assert.equal(match.text, "New York");
  assert.equal(match.candidates[0].heuristicScore, 0.5);
  assert.equal(match.candidates[0].matchMethod, "mention_token_coverage");
  assert.equal(match.candidates[0].scoreMeaning, "lexical_match_signal_not_probability_or_identity_confidence");
});

test("returns ambiguous_match for equal top candidates without choosing a winner", () => {
  const { result } = analyze("Alice builds robots.", [
    record("alice-a", "Alice"), record("alice-b", "Alice")
  ]);
  const match = mentionResults(result)[0];
  assert.equal(match.status, "ambiguous_match");
  assert.deepEqual(match.candidates.map(item => item.knowledgeId), ["alice-a", "alice-b"]);
});

test("does not ground unresolved pronouns", () => {
  const { result } = analyze("They build robots.", [record("they", "They")]);
  const match = mentionResults(result)[0];
  assert.equal(match.status, "not_attempted_unresolved_pronoun");
  assert.deepEqual(match.candidates, []);
});

test("does not match refuted or superseded records", () => {
  const { result } = analyze("Alice builds robots.", [
    record("refuted", "Alice", { status: "refuted" }),
    record("superseded", "Alice", { status: "superseded" })
  ]);
  assert.equal(mentionResults(result)[0].status, "unmatched");
});

test("retains epistemic status rather than upgrading a hypothesis", () => {
  const { result } = analyze("Alice builds robots.", [
    record("hypothesis", "Alice", { status: "hypothesis" })
  ]);
  assert.equal(mentionResults(result)[0].candidates[0].epistemicStatus, "hypothesis");
});

test("uses Unicode-aware matching and preserves original mention offsets", () => {
  const { result } = analyze("😀 Ａｌｉｃｅ builds robots.", [record("alice-normalized", "Alice")]);
  const match = mentionResults(result)[0];
  assert.equal(match.text, "Ａｌｉｃｅ");
  assert.equal(match.candidates[0].knowledgeId, "alice-normalized");
  assert.equal(result.offsetUnit, "utf16_code_units");
});

test("uses tags as an explicit lexical signal", () => {
  const { result } = analyze("Alice builds robots.", [
    record("robotics", "autonomous machines", { tags: ["robots", "automation"] })
  ]);
  const matches = mentionResults(result);
  assert.equal(matches[1].candidates[0].knowledgeId, "robotics");
});

test("returns unmatched when no candidate reaches the threshold", () => {
  const { result } = analyze("Alice builds robots.", [record("unrelated", "ocean chemistry")]);
  assert.equal(mentionResults(result)[0].status, "unmatched");
});

test("applies deterministic score and ID ordering and candidate limit", () => {
  const { result } = analyze("Alice builds robots.", [
    record("c", "Alice"), record("b", "Alice"), record("a", "Alice")
  ], { limit: 2 });
  assert.deepEqual(mentionResults(result)[0].candidates.map(item => item.knowledgeId), ["a", "b"]);
  assert.equal(mentionResults(result)[0].status, "ambiguous_match");
});

test("does not mutate the E004.2B knowledge classification", () => {
  const { result, knowledge } = analyze("Alice builds robots.", [record("alice", "Alice")]);
  const before = knowledge.snapshot();
  groundEnglishSemantics(representEnglishSemantics(input("Alice builds robots.")), knowledge);
  assert.deepEqual(knowledge.snapshot(), before);
  assert.equal(result.policy.writesKnowledge, false);
});

test("returns deterministic deeply immutable output", () => {
  const semantic = representEnglishSemantics(input("Alice builds robots."));
  const knowledge = new KnowledgeClassification({ records: [record("alice", "Alice")] });
  const a = groundEnglishSemantics(semantic, knowledge);
  const b = groundEnglishSemantics(semantic, knowledge);
  assert.deepEqual(a, b);
  assert.equal(Object.isFrozen(a.sentences[0].clauses[0].mentions[0].candidates[0]), true);
  assert.throws(() => { a.sentences[0].clauses[0].mentions[0].status = "validated"; }, TypeError);
});

test("rejects malformed semantic envelopes and source hashes", () => {
  const semantic = representEnglishSemantics(input("Alice builds robots."));
  const knowledge = new KnowledgeClassification({ records: [record("alice", "Alice")] });
  assert.throws(() => groundEnglishSemantics({ ...semantic, capability: "other" }, knowledge), /contract/);
  assert.throws(() => groundEnglishSemantics({ ...semantic, sourceTextSha256: "bad" }, knowledge), /SHA-256/);
});

test("rejects invalid options and malformed knowledge sources", () => {
  const semantic = representEnglishSemantics(input("Alice builds robots."));
  const knowledge = new KnowledgeClassification({ records: [record("alice", "Alice")] });
  assert.throws(() => groundEnglishSemantics(semantic, knowledge, { minScore: 0 }), /minScore/);
  assert.throws(() => groundEnglishSemantics(semantic, knowledge, { limit: 0 }), /limit/);
  assert.throws(() => groundEnglishSemantics(semantic, { listRecords: () => "not-array" }), /array/);
  assert.throws(() => groundEnglishSemantics(semantic, { listRecords: () => [record("bad", "Bad", { status: "unknown" })] }), /malformed/);
});

test("rejects duplicate knowledge IDs from a read-only source", () => {
  const semantic = representEnglishSemantics(input("Alice builds robots."));
  const duplicate = record("same", "Alice");
  assert.throws(() => groundEnglishSemantics(semantic, {
    listRecords: () => [duplicate, duplicate]
  }), /duplicate record IDs/);
});
