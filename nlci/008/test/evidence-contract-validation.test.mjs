import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const schemaDir = new URL("../schemas/", import.meta.url);
async function readJson(name) {
  return JSON.parse(await readFile(fileURLToPath(new URL(name, schemaDir)), "utf8"));
}

const manifest = await readJson("evidence-lifecycle-contract-1.0.json");
const manifestSchema = await readJson("evidence-lifecycle-manifest-1.0.schema.json");
const metadataSchema = await readJson("evidence-metadata-1.0.schema.json");
const payloadSchema = await readJson("evidence-payload-1.0.schema.json");
const transitionSchema = await readJson("evidence-transition-command-1.0.schema.json");
const apiSchema = await readJson("evidence-api-1.0.schema.json");

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(metadataSchema);
ajv.addSchema(payloadSchema);
ajv.addSchema(transitionSchema);
ajv.addSchema(apiSchema);
const validateManifest = ajv.compile(manifestSchema);
const validateMetadata = ajv.compile(metadataSchema);
const validatePayload = ajv.compile(payloadSchema);
const validateTransition = ajv.compile(transitionSchema);
const validateGetResponse = ajv.compile({ $ref: apiSchema.$id + "#/$defs/getEvidenceResponse" });
const validateListResponse = ajv.compile({ $ref: apiSchema.$id + "#/$defs/listEvidenceResponse" });
const validateRevisionResponse = ajv.compile({ $ref: apiSchema.$id + "#/$defs/getEvidenceRevisionResponse" });
const validateListRequest = ajv.compile({ $ref: apiSchema.$id + "#/$defs/listEvidenceForTargetRequest" });

const now = "2026-12-15T10:00:00.000Z";
function validMetadata(overrides = {}) {
  return {
    contractVersion: "1.0", recordType: "evidence_metadata",
    evidenceId: "evidence:001", ownerScopeId: "owner:001",
    targetRefs: [{ targetType: "knowledge_record", targetId: "knowledge:001" }],
    declaredStance: "supports",
    source: { sourceType: "user_input", sourceId: "session:001" },
    provenance: { producer: "nlci", producerVersion: "1.0", capturedAt: now },
    payloadMode: "metadata_only", lifecycleState: "pending",
    legalHold: { active: false }, revision: "rev:1", createdAt: now, updatedAt: now,
    ...overrides
  };
}
function validPayload(overrides = {}) {
  return {
    contractVersion: "1.0", recordType: "evidence_payload",
    payloadId: "payload:001", evidenceId: "evidence:001", ownerScopeId: "owner:001",
    mediaType: "text/plain", plaintextByteLength: 12, payloadState: "staged",
    encryptionFormatVersion: "1", algorithm: "AES-256-GCM",
    payloadRevision: "payload-rev:1", createdAt: now, updatedAt: now,
    ...overrides
  };
}
function error(code = "not_found") {
  return { status: "error", error: { code, retryable: false, correlationId: "corr:001" } };
}
function ok(data) { return { status: "ok", data }; }
function transition(resourceType, from, to) {
  const machine = resourceType === "evidence" ? manifest.evidence : manifest.payload;
  return machine.transitions.find(item => item.from === from && item.to === to);
}
function assertAllowedTransition(resourceType, command) {
  const machine = resourceType === "evidence" ? manifest.evidence : manifest.payload;
  assert.ok(machine.transitions.some(item => item.from === command.from && item.to === command.to),
    `unlisted ${resourceType} transition ${command.from} -> ${command.to}`);
}

test("lifecycle manifest validates against a genuine Draft 2020-12 schema", () => {
  assert.equal(manifestSchema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(validateManifest(manifest), true, JSON.stringify(validateManifest.errors));
  assert.equal(Object.hasOwn(manifest, "$schema"), false, "manifest must not masquerade as a JSON Schema");
  const invalid = structuredClone(manifest);
  invalid.evidence.transitions[0].to = "unknown_state";
  assert.equal(validateManifest(invalid), true, "manifest schema checks shape; graph semantics are tested separately");
  assert.equal(manifest.manifestVersion, "1.0");
  for (const [name, machine] of [["evidence", manifest.evidence], ["payload", manifest.payload]]) {
    assert.ok(machine.initialStates.every(state => machine.states.includes(state)), name + " initial states must be declared");
    assert.ok(machine.terminalStates.every(state => machine.states.includes(state)), name + " terminal states must be declared");
    const seen = new Set();
    for (const edge of machine.transitions) {
      assert.ok(machine.states.includes(edge.from), name + " transition source must be declared");
      assert.ok(machine.states.includes(edge.to), name + " transition target must be declared");
      assert.ok(!machine.terminalStates.includes(edge.from), name + " terminal states cannot have outgoing transitions");
      const key = edge.from + "->" + edge.to;
      assert.ok(!seen.has(key), name + " transition edges must be unique");
      seen.add(key);
    }
  }
});

test("evidence metadata schema accepts metadata-only and required-payload records", () => {
  assert.equal(validateMetadata(validMetadata()), true, JSON.stringify(validateMetadata.errors));
  const required = validMetadata({ payloadMode: "required", payloadRef: "payload:001" });
  assert.equal(validateMetadata(required), true, JSON.stringify(validateMetadata.errors));
});

test("evidence metadata rejects unknown states, invalid payload-mode combinations and leaked internals", () => {
  assert.equal(validateMetadata(validMetadata({ lifecycleState: "pending_upload" })), false);
  assert.equal(validateMetadata(validMetadata({ payloadMode: "metadata_only", payloadRef: "payload:001" })), false);
  assert.equal(validateMetadata(validMetadata({ payloadMode: "required" })), false);
  assert.equal(validateMetadata(validMetadata({ plaintextDigest: "a".repeat(64) })), false);
});

test("payload metadata schema accepts canonical states and rejects unknown states", () => {
  assert.equal(validatePayload(validPayload()), true, JSON.stringify(validatePayload.errors));
  assert.equal(validatePayload(validPayload({ payloadState: "verified_quarantined" })), true);
  assert.equal(validatePayload(validPayload({ payloadState: "payload_verified" })), false);
  assert.equal(validatePayload(validPayload({ plaintextDigest: "a".repeat(64) })), false);
});

test("transition command schema and manifest graph reject unlisted lifecycle edges", () => {
  const command = {
    contractVersion: "1.0", recordType: "evidence_transition_command",
    resourceType: "evidence", resourceId: "evidence:001",
    from: "pending", to: "active", operationId: "op:001",
    requestedBy: "workload:nlci", expectedRevision: "rev:1"
  };
  assert.equal(validateTransition(command), true, JSON.stringify(validateTransition.errors));
  assertAllowedTransition("evidence", command);
  const illegal = { ...command, to: "deleted_tombstone" };
  assert.equal(validateTransition(illegal), true, "shape is valid but edge must be rejected by the manifest graph");
  assert.throws(() => assertAllowedTransition("evidence", illegal), /unlisted evidence transition/);
  assert.equal(validateTransition({ ...command, unexpected: true }), false);
});

test("every declared lifecycle transition requires durable mandatory audit acceptance", () => {
  for (const [name, machine] of [["evidence", manifest.evidence], ["payload", manifest.payload]]) {
    for (const edge of machine.transitions) {
      assert.ok(edge.auditEvent, `${name} ${edge.from}->${edge.to} lacks audit event`);
      assert.ok(edge.preconditions.includes("mandatory_audit_transaction_commits"),
        `${name} ${edge.from}->${edge.to} lacks mandatory audit commit precondition`);
    }
  }
});

test("required-payload activation couples evidence active and payload available in one audited transaction", () => {
  const activateEvidence = transition("evidence", "pending", "active");
  const activatePayload = transition("payload", "verified_quarantined", "available");
  assert.ok(activateEvidence.preconditions.includes("mandatory_audit_transaction_commits"));
  assert.ok(activateEvidence.preconditions.includes("required_payload_and_evidence_activation_committed_in_one_transaction_when_payloadMode_required"));
  assert.ok(activatePayload.preconditions.includes("payload_available_and_evidence_active_committed_atomically_with_mandatory_audit"));
  assert.ok(manifest.globalInvariants.includes("no_lifecycle_state_is_visible_before_its_required_audit_transaction_commits"));
});

test("metadata get API accepts typed success and non-disclosing not_found only", () => {
  assert.equal(validateGetResponse(ok(validMetadata())), true, JSON.stringify(validateGetResponse.errors));
  assert.equal(validateGetResponse(error("not_found")), true, JSON.stringify(validateGetResponse.errors));
  assert.equal(validateGetResponse(error("integrity_failure")), false);
  assert.equal(validateGetResponse(ok({ ...validMetadata(), payloadState: "available" })), false);
});

test("metadata list API distinguishes successful empty results from errors", () => {
  assert.equal(validateListResponse(ok({ records: [], nextCursor: null, snapshotRevision: "snap:1" })), true);
  assert.equal(validateListResponse(error("stale_snapshot")), true);
  assert.equal(validateListResponse({ status: "ok", data: { records: [], nextCursor: null } }), false);
  assert.equal(validateListResponse(error("integrity_failure")), false);
});

test("metadata revision API validates its typed response", () => {
  assert.equal(validateRevisionResponse(ok({ revision: "rev:9" })), true);
  assert.equal(validateRevisionResponse(error("not_found")), true);
  assert.equal(validateRevisionResponse(ok({ revision: "rev:9", payloadState: "available" })), false);
});

test("list request and opaque snapshot cursor are bounded and typed", () => {
  const request = { targetRef: { targetType: "knowledge_record", targetId: "knowledge:001" }, limit: 50, cursor: "opaque-signed-snapshot-reference" };
  assert.equal(validateListRequest(request), true, JSON.stringify(validateListRequest.errors));
  assert.equal(validateListRequest({ targetRef: request.targetRef, limit: 501 }), false);
  assert.equal(validateListRequest({ targetRef: request.targetRef, cursor: "" }), false);
  assert.equal(validateListRequest({ targetRef: request.targetRef, unexpected: true }), false);
});
