import test from "node:test";
import assert from "node:assert/strict";
import {
  buildKuralPhraseLearningRecords,
  buildKuralPhraseKnowledgeCandidates
} from "../src/kural-phrase-learning.mjs";

const recordedAt = "2026-12-08T18:00:00.000Z";

test("phrase annotations become canonical shared BRAIN-OS language records", () => {
  const records = buildKuralPhraseLearningRecords({ recordedAt });
  assert.equal(records.length, 42);
  assert.ok(records.every(record =>
    record.language === "ta" &&
    record.unitType === "phrase" &&
    record.register === "classical" &&
    record.reviewStatus === "candidate" &&
    record.provenance.sourceId === "kural-reference-annotation-v1"
  ));
  assert.equal(new Set(records.map(record => record.recordId)).size, records.length);
});

test("gloss and grammar-role claims retain separate confidence and evidence", () => {
  const records = buildKuralPhraseLearningRecords({ recordedAt });
  const kural1Letter = records.find(record => record.recordId === "ta:classical:kural-1:phrase-1");
  assert.ok(kural1Letter);
  assert.deepEqual(kural1Letter.claims.map(claim => claim.type), [
    "gloss-candidate",
    "grammatical-semantic-role-candidate"
  ]);
  assert.ok(kural1Letter.claims.every(claim => claim.evidenceRefs.length > 0));
  assert.ok(kural1Letter.claims.every(claim => claim.confidence < 0.5));
});

test("E004.2B adaptation keeps every unreviewed phrase claim as a hypothesis", () => {
  const candidates = buildKuralPhraseKnowledgeCandidates({ recordedAt });
  assert.equal(candidates.length, 0 + buildKuralPhraseLearningRecords({ recordedAt })
    .reduce((sum, record) => sum + record.claims.length, 0));
  assert.ok(candidates.length > 0);
  assert.ok(candidates.every(record => record.status === "hypothesis"));
  assert.ok(candidates.every(record => record.evidenceRefs.length > 0));
});

test("the builder rejects missing or invalid provenance timestamps", () => {
  assert.throws(() => buildKuralPhraseLearningRecords(), /recordedAt/);
  assert.throws(() => buildKuralPhraseLearningRecords({ recordedAt: "not-a-date" }), /recordedAt/);
});
