import test from "node:test";
import assert from "node:assert/strict";
import {
  createEnglishInputRecord,
  validateEnglishInputRecord
} from "../src/english-input.mjs";

const receivedAt = "2026-12-15T12:00:00.000Z";

test("creates a versioned NLCI-001 envelope with auditable provenance", () => {
  const record = createEnglishInputRecord({
    text: "Technology will change how people work.",
    recordId: "nlci-test-001",
    receivedAt
  });
  assert.equal(record.schemaVersion, 1);
  assert.equal(record.capability, "NLCI-001");
  assert.equal(record.language, "en");
  assert.equal(record.inputType, "statement");
  assert.equal(record.provenance.sourceType, "user_input");
  assert.equal(record.provenance.sourceRef, "nlci-input:nlci-test-001");
  assert.equal(record.provenance.recordedAt, receivedAt);
  assert.match(record.textSha256, /^[a-f0-9]{64}$/);
});

test("preserves the exact original text including whitespace, punctuation and Unicode", () => {
  const original = "  “AI may help.”\n\tBut will it?  ";
  const record = createEnglishInputRecord({ text: original, recordId: "exact", receivedAt });
  assert.equal(record.text, original);
  assert.equal(validateEnglishInputRecord(record).text, original);
});

test("uses a stable SHA-256 fingerprint for identical exact input", () => {
  const first = createEnglishInputRecord({ text: "A statement.", recordId: "one", receivedAt });
  const second = createEnglishInputRecord({ text: "A statement.", recordId: "two", receivedAt });
  assert.equal(first.textSha256, second.textSha256);
  assert.notEqual(first.textSha256, createEnglishInputRecord({
    text: "A statement. ", recordId: "three", receivedAt
  }).textSha256);
});

test("rejects empty and whitespace-only input", () => {
  for (const text of ["", " ", "\n\t"]) {
    assert.throws(() => createEnglishInputRecord({ text, receivedAt }), /non-empty/);
  }
});

test("rejects non-string and oversized input", () => {
  assert.throws(() => createEnglishInputRecord({ text: 42, receivedAt }), /non-empty/);
  assert.throws(() => createEnglishInputRecord({ text: "x".repeat(10_001), receivedAt }), /10,000/);
});

test("rejects invalid identifiers and timestamps", () => {
  assert.throws(() => createEnglishInputRecord({ text: "Valid.", recordId: " ", receivedAt }), /recordId/);
  assert.throws(() => createEnglishInputRecord({ text: "Valid.", recordId: "x".repeat(129), receivedAt }), /recordId/);
  assert.throws(() => createEnglishInputRecord({ text: "Valid.", receivedAt: "not-a-date" }), /canonical ISO-8601/);
  assert.throws(() => createEnglishInputRecord({ text: "Valid.", receivedAt: "2026-02-30T12:00:00.000Z" }), /valid canonical/);
});

test("rejects unsupported schema, language and input type", () => {
  const valid = createEnglishInputRecord({ text: "Valid.", recordId: "schema", receivedAt });
  assert.throws(() => validateEnglishInputRecord({ ...valid, schemaVersion: 2 }), /schemaVersion/);
  assert.throws(() => validateEnglishInputRecord({ ...valid, language: "ta" }), /language/);
  assert.throws(() => validateEnglishInputRecord({ ...valid, inputType: "question" }), /inputType/);
});

test("rejects tampered text and mismatched content hash", () => {
  const valid = createEnglishInputRecord({ text: "Original.", recordId: "hash", receivedAt });
  assert.throws(() => validateEnglishInputRecord({ ...valid, text: "Altered." }), /hash/);
  assert.throws(() => validateEnglishInputRecord({ ...valid, textSha256: "0".repeat(64) }), /hash/);
});

test("rejects invalid provenance", () => {
  const valid = createEnglishInputRecord({ text: "Valid.", recordId: "provenance", receivedAt });
  assert.throws(() => validateEnglishInputRecord({
    ...valid, provenance: { ...valid.provenance, sourceRef: "other" }
  }), /provenance/);
  assert.throws(() => validateEnglishInputRecord({
    ...valid, provenance: { ...valid.provenance, sourceType: "system_inference" }
  }), /provenance/);
});

test("returns immutable defensive records", () => {
  const valid = createEnglishInputRecord({ text: "Immutable.", recordId: "immutable", receivedAt });
  const checked = validateEnglishInputRecord(valid);
  assert.ok(Object.isFrozen(checked));
  assert.ok(Object.isFrozen(checked.provenance));
  assert.notEqual(checked, valid);
  assert.throws(() => { checked.text = "changed"; }, TypeError);
  assert.throws(() => { checked.provenance.sourceType = "changed"; }, TypeError);
});

test("does not claim language detection or semantic interpretation", () => {
  const record = createEnglishInputRecord({ text: "All birds can fly.", recordId: "no-interpretation", receivedAt });
  assert.deepEqual(Object.keys(record).sort(), [
    "capability", "inputType", "language", "provenance", "receivedAt",
    "recordId", "schemaVersion", "text", "textSha256"
  ]);
  assert.equal(record.text, "All birds can fly.");
});
