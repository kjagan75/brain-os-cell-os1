import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const schemaPath = fileURLToPath(new URL("../schemas/observation-contract-1.0.schema.json", import.meta.url));
const schema = JSON.parse(await readFile(schemaPath, "utf8"));

function validObservation(overrides = {}) {
  return {
    contractVersion: "1.0",
    recordType: "observation",
    observationId: "obs:unit-test-001",
    observedAt: "2026-12-15T10:00:00.000Z",
    receivedAt: "2026-12-15T10:00:01.000Z",
    source: { modality: "text", sourceType: "user_input", sourceId: "session-1" },
    provenance: { producer: "nlci-input", producerVersion: "1.0.0", capturedAt: "2026-12-15T10:00:00.000Z" },
    content: {
      representation: "inline_text",
      mediaType: "text/plain; charset=utf-8",
      sha256: "a".repeat(64),
      text: "The original observation is preserved."
    },
    ...overrides
  };
}

function assertEnvelopeShape(record) {
  assert.equal(record.contractVersion, "1.0");
  assert.equal(record.recordType, "observation");
  assert.match(record.observationId, /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
  assert.ok(Number.isFinite(Date.parse(record.observedAt)));
  assert.ok(Number.isFinite(Date.parse(record.receivedAt)));
  assert.ok(["text", "image", "audio", "video", "sensor", "telemetry", "structured"].includes(record.source.modality));
  assert.ok(["user_input", "device", "connector", "external_source", "system"].includes(record.source.sourceType));
  assert.ok(record.source.sourceId.length > 0 && record.source.sourceId.length <= 256);
  assert.ok(record.provenance.producer.length > 0);
  assert.ok(record.provenance.producerVersion.length > 0);
  assert.ok(Number.isFinite(Date.parse(record.provenance.capturedAt)));
  assert.match(record.content.sha256, /^[a-f0-9]{64}$/);
  const fields = {
    inline_text: ["text"],
    structured_value: ["value"],
    external_ref: ["payloadRef"]
  };
  assert.ok(Object.hasOwn(fields, record.content.representation));
  const selected = fields[record.content.representation];
  assert.ok(selected.every(key => Object.hasOwn(record.content, key)));
  assert.equal(["text", "value", "payloadRef"].filter(key => Object.hasOwn(record.content, key)).length, 1);
  if (record.content.representation === "inline_text") assert.equal(typeof record.content.text, "string");
  if (record.content.representation === "structured_value") assert.ok(record.content.value && typeof record.content.value === "object" && !Array.isArray(record.content.value));
  if (record.content.representation === "external_ref") assert.ok(record.content.payloadRef.length > 0);
}

test("publishes a draft-2020-12 JSON Schema with a strict versioned envelope", () => {
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(schema.properties.contractVersion.const, "1.0");
  assert.equal(schema.properties.recordType.const, "observation");
  assert.equal(schema.additionalProperties, false);
  for (const key of ["contractVersion", "recordType", "observationId", "observedAt", "receivedAt", "source", "provenance", "content"]) {
    assert.ok(schema.required.includes(key), key + " must remain required");
  }
});

test("accepts a text observation while preserving exact source text", () => {
  const record = validObservation();
  assertEnvelopeShape(record);
  assert.equal(record.content.text, "The original observation is preserved.");
});

test("supports non-text modalities without changing the observation envelope", () => {
  for (const modality of ["image", "audio", "video", "sensor", "telemetry", "structured"]) {
    const record = validObservation({
      source: { modality, sourceType: modality === "sensor" ? "device" : "connector", sourceId: "source-1" },
      content: { representation: "external_ref", mediaType: "application/octet-stream", sha256: "b".repeat(64), payloadRef: "payload:opaque-123" }
    });
    assertEnvelopeShape(record);
  }
});

test("supports structured values as a distinct content representation", () => {
  const record = validObservation({
    source: { modality: "structured", sourceType: "connector", sourceId: "telemetry-feed" },
    content: { representation: "structured_value", mediaType: "application/json", sha256: "c".repeat(64), value: { temperatureC: 21.5, unit: "C" } }
  });
  assertEnvelopeShape(record);
});

test("rejects unsupported contract versions and record types", () => {
  assert.throws(() => assertEnvelopeShape({ ...validObservation(), contractVersion: "2.0" }));
  assert.throws(() => assertEnvelopeShape({ ...validObservation(), recordType: "knowledge" }));
});

test("rejects unknown modalities and source types", () => {
  assert.throws(() => assertEnvelopeShape({ ...validObservation(), source: { modality: "thought", sourceType: "user_input", sourceId: "s1" } }));
  assert.throws(() => assertEnvelopeShape({ ...validObservation(), source: { modality: "text", sourceType: "inference", sourceId: "s1" } }));
});

test("requires exactly one content representation and its corresponding payload field", () => {
  const textAndRef = validObservation({
    content: { ...validObservation().content, payloadRef: "payload:also-present" }
  });
  assert.throws(() => assertEnvelopeShape(textAndRef));
  const missingText = validObservation({ content: { representation: "inline_text", mediaType: "text/plain", sha256: "a".repeat(64) } });
  assert.throws(() => assertEnvelopeShape(missingText));
  const missingRef = validObservation({ content: { representation: "external_ref", mediaType: "image/png", sha256: "a".repeat(64) } });
  assert.throws(() => assertEnvelopeShape(missingRef));
});

test("rejects malformed content digests and empty source identifiers", () => {
  assert.throws(() => assertEnvelopeShape({ ...validObservation(), content: { ...validObservation().content, sha256: "not-a-digest" } }));
  assert.throws(() => assertEnvelopeShape({ ...validObservation(), source: { modality: "text", sourceType: "user_input", sourceId: "" } }));
});

test("keeps provenance explicit and distinct from semantic interpretation", () => {
  const record = validObservation();
  assertEnvelopeShape(record);
  assert.ok(record.provenance.producer);
  assert.equal(Object.hasOwn(record, "meaning"), false);
  assert.equal(Object.hasOwn(record, "truth"), false);
  assert.equal(Object.hasOwn(record, "confidence"), false);
  assert.equal(Object.hasOwn(record, "knowledgeStatus"), false);
});

test("allows parent observation references while keeping the provenance object bounded", () => {
  const record = validObservation({
    provenance: {
      producer: "sensor-gateway",
      producerVersion: "2.1",
      capturedAt: "2026-12-15T10:00:00.000Z",
      parentObservationIds: ["obs:parent-1", "obs:parent-2"]
    }
  });
  assertEnvelopeShape(record);
  assert.equal(record.provenance.parentObservationIds.length, 2);
});
