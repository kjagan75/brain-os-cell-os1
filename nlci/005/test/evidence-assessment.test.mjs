import test from "node:test";
import assert from "node:assert/strict";
import { createEnglishInputRecord } from "../../001/src/english-input.mjs";
import { representEnglishSemantics } from "../../003/src/semantic-representation.mjs";
import { KnowledgeClassification } from "../../../e0042b/src/knowledge-classification.mjs";
import { groundEnglishSemantics } from "../../004/src/knowledge-grounding.mjs";
import { assessNLCIEvidence } from "../src/evidence-assessment.mjs";

const at = "2026-12-15T12:00:00.000Z";
const input = text => createEnglishInputRecord({ text, recordId: "nlci-005-test", receivedAt: at });
const provenance = { sourceType: "user_input", sourceRef: "test-source", recordedAt: at };
const knowledgeRecord = (id, content, evidenceRefs) => ({
  id, content, kind: "entity", status: "hypothesis", confidence: 0.6,
  tags: [], provenance, evidenceRefs
});
const evidence = (id, knowledgeId, stance, extra = {}) => ({
  id, knowledgeId, stance, sourceType: "experiment", sourceRef: "experiment:" + id,
  recordedAt: at, ...extra
});
function grounded(text, refs = ["ev-a", "ev-b"]) {
  const semantic = representEnglishSemantics(input(text));
  const knowledge = new KnowledgeClassification({
    records: [knowledgeRecord("alice", "Alice", refs)]
  });
  return { result: groundEnglishSemantics(semantic, knowledge), knowledge };
}
const assessments = result => result.sentences.flatMap(s => s.clauses.flatMap(c => c.mentions))
  .flatMap(m => m.candidates.map(c => c.assessment));

test("reports mixed source-declared stances without judging truth", () => {
  const { result } = grounded("Alice builds robots.");
  const output = assessNLCIEvidence(result, { listEvidence: () => [
    evidence("ev-a", "alice", "supports"), evidence("ev-b", "alice", "contradicts")
  ]});
  const item = assessments(output)[0];
  assert.equal(item.metadataStatus, "mixed_declared_stances");
  assert.deepEqual(item.stanceCounts, { supports: 1, contradicts: 1, contextual: 0, unknown: 0 });
  assert.equal(output.policy.computesTruthOrConfidence, false);
});

test("reports support-only metadata and descriptive source diversity", () => {
  const { result } = grounded("Alice builds robots.");
  const output = assessNLCIEvidence(result, { listEvidence: () => [
    evidence("ev-a", "alice", "supports", { sourceRef: "source-one" }),
    evidence("ev-b", "alice", "supports", { sourceRef: "source-two" })
  ]});
  const item = assessments(output)[0];
  assert.equal(item.metadataStatus, "support_only_metadata");
  assert.equal(item.distinctProvenanceReferenceCount, 2);
  assert.equal(item.sourceDiversityMeaning, "descriptive_metadata_only_not_independence_or_credibility");
});

test("separates missing evidence references from resolved records", () => {
  const { result } = grounded("Alice builds robots.", ["ev-a", "missing"]);
  const output = assessNLCIEvidence(result, { listEvidence: () => [evidence("ev-a", "alice", "supports")] });
  const item = assessments(output)[0];
  assert.equal(item.metadataStatus, "partially_resolved_evidence_references");
  assert.equal(item.declaredStanceStatus, "support_only_metadata");
  assert.deepEqual(item.missingEvidenceRefs, ["missing"]);
  assert.equal(item.resolvedEvidence.length, 1);
});

test("reports target mismatch and excludes it from stance counts", () => {
  const { result } = grounded("Alice builds robots.", ["ev-a"]);
  const output = assessNLCIEvidence(result, { listEvidence: () => [evidence("ev-a", "someone-else", "supports")] });
  const item = assessments(output)[0];
  assert.equal(item.metadataStatus, "target_mismatch_only");
  assert.equal(item.stanceCounts.supports, 0);
  assert.equal(item.targetMismatches[0].actualKnowledgeId, "someone-else");
});

test("reports unresolved references when no exact evidence ID exists", () => {
  const { result } = grounded("Alice builds robots.", ["missing"]);
  const output = assessNLCIEvidence(result, { listEvidence: () => [] });
  assert.equal(assessments(output)[0].metadataStatus, "unresolved_evidence_references");
});

test("reports candidates without evidence references explicitly", () => {
  const { result } = grounded("Alice builds robots.", []);
  const output = assessNLCIEvidence(result, { listEvidence: () => [] });
  assert.equal(assessments(output)[0].metadataStatus, "no_evidence_references");
});

test("preserves ambiguous grounding and hypothesis epistemic status", () => {
  const semantic = representEnglishSemantics(input("Alice builds robots."));
  const knowledge = new KnowledgeClassification({ records: [
    knowledgeRecord("alice-a", "Alice", ["ev-a"]),
    knowledgeRecord("alice-b", "Alice", ["ev-b"])
  ]});
  const grounding = groundEnglishSemantics(semantic, knowledge);
  const output = assessNLCIEvidence(grounding, { listEvidence: () => [
    evidence("ev-a", "alice-a", "supports"), evidence("ev-b", "alice-b", "unknown")
  ]});
  const mentions = output.sentences.flatMap(s => s.clauses.flatMap(c => c.mentions));
  assert.equal(mentions[0].status, "ambiguous_match");
  assert.deepEqual(mentions[0].candidates.map(c => c.assessment.epistemicStatus), ["hypothesis", "hypothesis"]);
});

test("does not mutate evidence source and returns deterministic immutable output", () => {
  const { result } = grounded("Alice builds robots.");
  const rows = [evidence("ev-a", "alice", "supports")];
  const source = { listEvidence: () => structuredClone(rows) };
  const before = structuredClone(rows);
  const a = assessNLCIEvidence(result, source);
  const b = assessNLCIEvidence(result, source);
  assert.deepEqual(a, b);
  assert.deepEqual(rows, before);
  assert.equal(Object.isFrozen(a.sentences[0].clauses[0].mentions[0].candidates[0].assessment.resolvedEvidence[0]), true);
  assert.throws(() => { a.sentences[0].clauses[0].mentions[0].status = "candidate_match"; }, TypeError);
});

test("rejects malformed envelopes, adapters, evidence records and duplicate IDs", () => {
  const { result } = grounded("Alice builds robots.");
  assert.throws(() => assessNLCIEvidence({ ...result, capability: "bad" }, { listEvidence: () => [] }), /contract/);
  assert.throws(() => assessNLCIEvidence(result, {}), /listEvidence/);
  assert.throws(() => assessNLCIEvidence(result, { listEvidence: () => "bad" }), /array/);
  assert.throws(() => assessNLCIEvidence(result, { listEvidence: () => [evidence("x", "alice", "invalid")] }), /malformed/);
  assert.throws(() => assessNLCIEvidence(result, { listEvidence: () => [evidence("x", "alice", "supports"), evidence("x", "alice", "supports")] }), /duplicate/);
  assert.throws(() => assessNLCIEvidence(result, { listEvidence: () => [evidence("x", "alice", "supports", { recordedAt: "not-a-date" })] }), /malformed/);
  assert.throws(() => assessNLCIEvidence(result, { listEvidence: () => [evidence("x", "alice", "supports", { recordedAt: "2026-02-31T12:00:00.000Z" })] }), /malformed/);
  assert.throws(() => assessNLCIEvidence({
    ...result,
    sentences: result.sentences.map(sentence => ({
      ...sentence,
      clauses: sentence.clauses.map(clause => ({
        ...clause,
        mentions: clause.mentions.map(mention => ({
          ...mention,
          candidates: mention.candidates.map(candidate => ({
            ...candidate, evidenceRefs: ["same", "same"]
          }))
        }))
      }))
    }))
  }, { listEvidence: () => [] }), /must not contain duplicates/);
});

test("counts unusual source-type labels safely as data", () => {
  const { result } = grounded("Alice builds robots.", ["ev-a"]);
  const output = assessNLCIEvidence(result, { listEvidence: () => [
    evidence("ev-a", "alice", "supports", { sourceType: "__proto__" })
  ]});
  assert.equal(output.sentences[0].clauses[0].mentions[0].candidates[0].assessment.sourceTypeCounts["__proto__"], 1);
});

test("retains contextual and unknown labels rather than inferring a verdict", () => {
  const { result } = grounded("Alice builds robots.");
  const output = assessNLCIEvidence(result, { listEvidence: () => [
    evidence("ev-a", "alice", "contextual"), evidence("ev-b", "alice", "unknown")
  ]});
  assert.equal(assessments(output)[0].metadataStatus, "unknown_stance_metadata");
  assert.equal(assessments(output)[0].stanceCounts.contextual, 1);
  assert.equal(assessments(output)[0].stanceCounts.unknown, 1);
});
