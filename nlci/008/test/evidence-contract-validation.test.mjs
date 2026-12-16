import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { validateLifecycleManifest, createEvidencePayloadPairValidator, validateEvidenceLifecycleTransition } from "../lib/evidence-contract-invariants.mjs";

const schemaDir = new URL("../schemas/", import.meta.url);
async function readJson(name) {
  return JSON.parse(await readFile(fileURLToPath(new URL(name, schemaDir)), "utf8"));
}

const manifest = await readJson("evidence-lifecycle-contract-1.0.json");
const validatePair = createEvidencePayloadPairValidator(manifest);
const manifestSchema = await readJson("evidence-lifecycle-manifest-1.0.schema.json");
const metadataSchema = await readJson("evidence-metadata-1.0.schema.json");
const payloadSchema = await readJson("evidence-payload-1.0.schema.json");
const transitionSchema = await readJson("evidence-transition-command-1.0.schema.json");
const apiSchema = await readJson("evidence-api-1.0.schema.json");
const legalHoldSchema = await readJson("evidence-legal-hold-1.0.schema.json");

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(legalHoldSchema);
ajv.addSchema(metadataSchema);
ajv.addSchema(payloadSchema);
ajv.addSchema(transitionSchema);
ajv.addSchema(apiSchema);
const validateManifest = ajv.compile(manifestSchema);
const validateMetadata = ajv.compile(metadataSchema);
const validateLegalHold = ajv.compile(legalHoldSchema);
const validatePayload = ajv.compile(payloadSchema);
const validateTransition = ajv.compile(transitionSchema);
const validateGetResponse = ajv.compile({ $ref: apiSchema.$id + "#/$defs/getEvidenceResponse" });
const validateListResponse = ajv.compile({ $ref: apiSchema.$id + "#/$defs/listEvidenceResponse" });
const validateRevisionResponse = ajv.compile({ $ref: apiSchema.$id + "#/$defs/getEvidenceRevisionResponse" });
const validateListRequest = ajv.compile({ $ref: apiSchema.$id + "#/$defs/listEvidenceForTargetRequest" });

const now = "2026-12-15T10:00:00.000Z";
const HOLD_RECHECK_PRECONDITION = "legal_hold_rechecked_against_expected_evidence_revision_inside_same_sqlite_write_transaction";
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
  assert.equal(validateLifecycleManifest(manifest).valid, true, JSON.stringify(validateLifecycleManifest(manifest).errors));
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


test("lifecycle graph validator rejects undeclared endpoints, duplicate edges and invalid state declarations", () => {
  const cases = [
    ["unknown source", m => { m.evidence.transitions[0].from = "ghost"; }],
    ["unknown destination", m => { m.evidence.transitions[0].to = "ghost"; }],
    ["duplicate edge", m => { m.evidence.transitions.push(structuredClone(m.evidence.transitions[0])); }],
    ["undeclared initial state", m => { m.evidence.initialStates.push("ghost"); }],
    ["undeclared terminal state", m => { m.payload.terminalStates.push("ghost"); }],
    ["outgoing terminal edge", m => { m.evidence.transitions.push({ ...m.evidence.transitions[0], from: "deleted_tombstone", to: "pending" }); }],
    ["cross-resource state edge", m => { m.evidence.transitions[0].to = "available"; }]
  ];
  for (const [label, mutate] of cases) {
    const invalid = structuredClone(manifest);
    mutate(invalid);
    const result = validateLifecycleManifest(invalid);
    assert.equal(result.valid, false, label + " must be rejected");
    assert.ok(result.errors.length > 0, label + " must provide a diagnostic");
  }
});

test("legal-hold schema requires attribution for active holds and permits inactive history", () => {
  assert.equal(validateLegalHold({ active: false }), true, JSON.stringify(validateLegalHold.errors));
  assert.equal(validateLegalHold({ active: false, policyRef: "policy:old", placedAt: now, placedBy: "principal:old" }), true);
  assert.equal(validateLegalHold({ active: true, policyRef: "policy:1", placedAt: now, placedBy: "principal:1" }), true);
  for (const field of ["policyRef", "placedAt", "placedBy"]) {
    const invalid = { active: true, policyRef: "policy:1", placedAt: now, placedBy: "principal:1" };
    delete invalid[field];
    assert.equal(validateLegalHold(invalid), false, "active hold must require " + field);
  }
  assert.equal(validateLegalHold({ active: true, policyRef: "policy:1", placedAt: "not-a-date", placedBy: "principal:1" }), false);
  assert.equal(validateMetadata(validMetadata({ legalHold: { active: true } })), false);
  assert.equal(validateManifest(manifest), true, JSON.stringify(validateManifest.errors));
});

test("evidence/payload pair validator accepts valid metadata-only and required-payload pairs", () => {
  assert.deepEqual(validatePair(validMetadata()), { valid: true, errors: [] });
  const absent = validPayload({ payloadState: "not_present" });
  assert.equal(validatePair(validMetadata(), absent).valid, true);
  const evidence = validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "active" });
  const payload = validPayload({ payloadState: "available" });
  assert.equal(validatePair(evidence, payload).valid, true);
  assert.equal(validatePair(
    validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "restricted" }),
    validPayload({ payloadState: "restricted" })
  ).valid, true);
  assert.equal(validatePair(
    validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending" }),
    validPayload({ payloadState: "verified_quarantined" })
  ).valid, true);
});

test("evidence/payload pair validator rejects incompatible states, cross-scope and cross-record links", () => {
  const requiredActive = validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "active" });
  const invalidPairs = [
    [requiredActive, validPayload({ payloadState: "verified_quarantined" }), "active evidence with quarantined payload"],
    [requiredActive, validPayload({ payloadState: "failed" }), "active evidence with failed payload"],
    [requiredActive, validPayload({ payloadState: "purged" }), "active evidence with purged payload"],
    [validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending" }), validPayload({ payloadState: "available" }), "available payload with pending evidence"],
    [validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "restricted" }), validPayload({ payloadState: "available" }), "available payload with restricted evidence"],
    [validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending_deletion" }), validPayload({ payloadState: "available" }), "available payload with deleting evidence"],
    [validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "deleted_tombstone" }), validPayload({ payloadState: "available" }), "available payload with tombstoned evidence"],
    [requiredActive, validPayload({ evidenceId: "evidence:other", payloadState: "available" }), "mismatched evidence ID"],
    [requiredActive, validPayload({ ownerScopeId: "owner:other", payloadState: "available" }), "mismatched owner scope"],
    [requiredActive, validPayload({ payloadId: "payload:other", payloadState: "available" }), "mismatched payload reference"],
    [validMetadata(), validPayload({ payloadState: "available" }), "metadata-only evidence with available payload"],
    [validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "deleted_tombstone" }), validPayload({ payloadState: "crypto_erased" }), "tombstone before payload purge"]
  ];
  for (const [evidence, payload, label] of invalidPairs) {
    const result = validatePair(evidence, payload);
    assert.equal(result.valid, false, label + " must be rejected");
    assert.ok(result.errors.length > 0, label + " must provide a diagnostic");
  }
  assert.equal(validatePair(requiredActive, null).valid, false);
});


test("pair validator derives both state vocabularies from the canonical manifest and fails closed on drift", () => {
  for (const state of manifest.evidence.states) {
    const fixture = validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: state });
    const allowedPayloads = state === "pending" ? ["staged"] :
      state === "active" ? ["available"] :
      state === "restricted" ? ["restricted"] :
      state === "pending_deletion" ? ["purge_pending"] :
      state === "failed" ? ["failed"] : ["purged"];
    for (const payloadState of allowedPayloads) {
      assert.equal(validatePair(fixture, validPayload({ payloadState })).valid, true,
        `declared evidence state ${state} must have explicit pair behavior`);
    }
  }
  const newEvidenceState = structuredClone(manifest);
  newEvidenceState.evidence.states.push("future_state");
  assert.throws(() => createEvidencePayloadPairValidator(newEvidenceState), /every manifest evidence state/);
  const newPayloadState = structuredClone(manifest);
  newPayloadState.payload.states.push("future_payload_state");
  assert.throws(() => createEvidencePayloadPairValidator(newPayloadState), /every manifest payload state/);
  const unknown = validPayload({ payloadState: "future_payload_state" });
  const required = validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "active" });
  assert.equal(validatePair(required, unknown).valid, false);
});

test("active legal hold blocks payload crypto-erasure, physical purge and evidence tombstoning", () => {
  const held = validMetadata({
    payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending_deletion",
    legalHold: { active: true, policyRef: "policy:hold", placedAt: now, placedBy: "principal:legal" }
  });
  for (const payloadState of ["crypto_erased", "purged"]) {
    const result = validatePair(held, validPayload({ payloadState }));
    assert.equal(result.valid, false, `active hold must block payload ${payloadState}`);
    assert.ok(result.errors.some(message => /active legal hold blocks payload/.test(message)));
  }
  const tombstone = validMetadata({
    lifecycleState: "deleted_tombstone",
    legalHold: { active: true, policyRef: "policy:hold", placedAt: now, placedBy: "principal:legal" }
  });
  assert.equal(validatePair(tombstone).valid, false);
});

test("purge transitions require a fresh inactive hold check bound to the evidence revision", () => {
  const held = validMetadata({
    payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending_deletion",
    legalHold: { active: true, policyRef: "policy:hold", placedAt: now, placedBy: "principal:legal" }
  });
  const inactive = { ...held, legalHold: { active: false }, revision: "rev:2" };
  const payload = validPayload({ payloadState: "purge_pending" });
  const blocked = validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "purge_pending", to: "crypto_erased",
    evidence: held, payload, expectedEvidenceRevision: held.revision
  });
  assert.equal(blocked.valid, false);
  assert.ok(blocked.errors.some(message => /legal hold/.test(message)));

  const stale = validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "crypto_erased", to: "purged",
    evidence: inactive, payload: validPayload({ payloadState: "crypto_erased" }), expectedEvidenceRevision: "rev:1", expectedPayloadRevision: "payload-rev:1"
  });
  assert.equal(stale.valid, false);
  assert.ok(stale.errors.some(message => /revision changed/.test(message)));

  const current = validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "crypto_erased", to: "purged",
    evidence: inactive, payload: validPayload({ payloadState: "crypto_erased" }), expectedEvidenceRevision: "rev:2", expectedPayloadRevision: "payload-rev:1"
  });
  assert.equal(current.valid, true, JSON.stringify(current.errors));

  const tombstone = validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "pending_deletion", to: "deleted_tombstone",
    evidence: inactive, payload: validPayload({ payloadState: "purged" }), expectedEvidenceRevision: "rev:2"
  });
  assert.equal(tombstone.valid, true, JSON.stringify(tombstone.errors));
  const heldTombstone = validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "pending_deletion", to: "deleted_tombstone",
    evidence: held, payload: validPayload({ payloadState: "purged" }), expectedEvidenceRevision: held.revision
  });
  assert.equal(heldTombstone.valid, false);
});

test("every destructive manifest edge requires a transactional legal-hold recheck", () => {
  const valid = validateLifecycleManifest(manifest);
  assert.equal(valid.valid, true, JSON.stringify(valid.errors));
  const invalid = structuredClone(manifest);
  const edge = invalid.payload.transitions.find(item => item.from === "crypto_erased" && item.to === "purged");
  edge.preconditions = edge.preconditions.filter(item => item !== HOLD_RECHECK_PRECONDITION);
  const rejected = validateLifecycleManifest(invalid);
  assert.equal(rejected.valid, false);
  assert.ok(rejected.errors.some(message => /transactional legal-hold recheck/.test(message)));
});


test("destructive transitions bind payload identity and scope to the evidence snapshot", () => {
  const evidence = validMetadata({
    payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending_deletion",
    revision: "rev:7", legalHold: { active: false }
  });
  const basePayload = validPayload({ payloadState: "purge_pending", payloadRevision: "payload-rev:7" });
  const check = (payload, overrides = {}) => validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "purge_pending", to: "crypto_erased",
    evidence, payload, expectedEvidenceRevision: "rev:7",
    expectedPayloadRevision: "payload-rev:7", ...overrides
  });
  assert.equal(check(basePayload).valid, true);
  for (const [field, value] of [
    ["evidenceId", "evidence:other"],
    ["ownerScopeId", "owner:other"],
    ["payloadId", "payload:other"]
  ]) {
    assert.equal(check({ ...basePayload, [field]: value }).valid, false, field + " mismatch must fail");
  }
  assert.equal(check(basePayload, { expectedEvidenceRevision: "rev:stale" }).valid, false);
  assert.equal(check(basePayload, { expectedPayloadRevision: "payload-rev:stale" }).valid, false);
  assert.equal(check(basePayload, { expectedPayloadRevision: undefined }).valid, false);
});

test("evidence tombstoning validates the exact required evidence/payload pair", () => {
  const evidence = validMetadata({
    payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending_deletion",
    revision: "rev:8", legalHold: { active: false }
  });
  const good = validPayload({ payloadState: "purged" });
  const run = payload => validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "pending_deletion", to: "deleted_tombstone",
    evidence, payload, expectedEvidenceRevision: "rev:8"
  });
  assert.equal(run(good).valid, true);
  for (const [field, value] of [
    ["evidenceId", "evidence:other"],
    ["ownerScopeId", "owner:other"],
    ["payloadId", "payload:other"]
  ]) assert.equal(run({ ...good, [field]: value }).valid, false, field + " mismatch must fail tombstone");
  assert.equal(run(null).valid, false);
  const metadataOnly = validMetadata({
    lifecycleState: "pending_deletion", payloadMode: "metadata_only", revision: "rev:8",
    legalHold: { active: false }
  });
  assert.equal(validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "pending_deletion", to: "deleted_tombstone",
    evidence: metadataOnly, expectedEvidenceRevision: "rev:8"
  }).valid, true);
});

test("required-payload purge queueing is atomic across both resources and validates the resulting pair", () => {
  assert.equal(validateLifecycleManifest(manifest).valid, true);
  for (const [machine, target] of [[manifest.evidence, "pending_deletion"], [manifest.payload, "purge_pending"]]) {
    for (const edge of machine.transitions.filter(item => item.to === target)) {
      assert.ok(edge.preconditions.includes("deletion_request_is_non_executable_while_legal_hold_active_and_worker_must_recheck_hold_before_destructive_work"));
      assert.ok(edge.preconditions.includes("required_evidence_and_payload_queue_transitions_commit_atomically_with_audit_and_outbox"));
      assert.deepEqual([...edge.sideEffects].sort(), ["deny_payload_release", "enqueue_non_executable_purge_request_only_no_key_or_ciphertext_deletion"].sort());
    }
  }
  const heldActive = validMetadata({
    payloadMode: "required", payloadRef: "payload:001", lifecycleState: "active",
    legalHold: { active: true, policyRef: "policy:hold", placedAt: now, placedBy: "principal:legal" },
    revision: "rev:9"
  });
  const available = validPayload({ payloadState: "available", payloadRevision: "payload-rev:9" });
  const validQueued = validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "available", to: "purge_pending",
    evidence: heldActive, payload: available,
    pairedTransition: { resourceType: "evidence", from: "active", to: "pending_deletion" },
    expectedEvidenceRevision: "rev:9", expectedPayloadRevision: "payload-rev:9"
  });
  assert.equal(validQueued.valid, true, JSON.stringify(validQueued.errors));
  const payloadOnly = validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "available", to: "purge_pending",
    evidence: heldActive, payload: available,
    expectedEvidenceRevision: "rev:9", expectedPayloadRevision: "payload-rev:9"
  });
  assert.equal(payloadOnly.valid, false);
  assert.ok(payloadOnly.errors.some(message => /counterpart resource transition/.test(message)));
  const evidenceOnly = validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "active", to: "pending_deletion",
    evidence: heldActive, payload: available, expectedEvidenceRevision: "rev:9"
  });
  assert.equal(evidenceOnly.valid, false);
  assert.ok(evidenceOnly.errors.some(message => /counterpart resource transition/.test(message)));
  const unheld = { ...heldActive, legalHold: { active: false } };
  const unheldQueued = validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "active", to: "pending_deletion",
    evidence: unheld, payload: available,
    pairedTransition: { resourceType: "payload", from: "available", to: "purge_pending" },
    expectedEvidenceRevision: "rev:9", expectedPayloadRevision: "payload-rev:9"
  });
  assert.equal(unheldQueued.valid, true, JSON.stringify(unheldQueued.errors));
  const pending = validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending", revision: "rev:10" });
  const staged = validPayload({ payloadState: "staged", payloadRevision: "payload-rev:10" });
  assert.equal(validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "pending", to: "pending_deletion",
    evidence: pending, payload: staged,
    pairedTransition: { resourceType: "payload", from: "staged", to: "purge_pending" },
    expectedEvidenceRevision: "rev:10", expectedPayloadRevision: "payload-rev:10"
  }).valid, true);
  const restricted = validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "restricted", revision: "rev:11" });
  const restrictedPayload = validPayload({ payloadState: "restricted", payloadRevision: "payload-rev:11" });
  assert.equal(validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "restricted", to: "purge_pending",
    evidence: restricted, payload: restrictedPayload,
    pairedTransition: { resourceType: "evidence", from: "restricted", to: "pending_deletion" },
    expectedEvidenceRevision: "rev:11", expectedPayloadRevision: "payload-rev:11"
  }).valid, true);
  const metadataOnly = validMetadata({ lifecycleState: "pending", revision: "rev:12" });
  assert.equal(validateEvidenceLifecycleTransition({
    manifest, resourceType: "evidence", from: "pending", to: "pending_deletion",
    evidence: metadataOnly, expectedEvidenceRevision: "rev:12"
  }).valid, true);
});

test("queue validators require release denial and the exact side-effect allow-list", () => {
  const cases = [
    ["missing release denial", edge => { edge.sideEffects = ["enqueue_non_executable_purge_request_only_no_key_or_ciphertext_deletion"]; }],
    ["worker dispatch", edge => { edge.sideEffects.push("dispatch_purge_worker"); }],
    ["unrecognised side effect", edge => { edge.sideEffects.push("notify_external_executor"); }]
  ];
  for (const [label, mutate] of cases) {
    const invalid = structuredClone(manifest);
    const edge = invalid.payload.transitions.find(item => item.from === "available" && item.to === "purge_pending");
    mutate(edge);
    assert.equal(validateLifecycleManifest(invalid).valid, false, label + " must fail manifest validation");
    const request = validateEvidenceLifecycleTransition({
      manifest: invalid, resourceType: "payload", from: "available", to: "purge_pending",
      evidence: validMetadata({ payloadMode: "required", payloadRef: "payload:001", lifecycleState: "active", revision: "rev:13" }),
      payload: validPayload({ payloadState: "available", payloadRevision: "payload-rev:13" }),
      pairedTransition: { resourceType: "evidence", from: "active", to: "pending_deletion" },
      expectedEvidenceRevision: "rev:13", expectedPayloadRevision: "payload-rev:13"
    });
    assert.equal(request.valid, false, label + " must fail transition validation");
  }
  const missingAtomic = structuredClone(manifest);
  const edge = missingAtomic.evidence.transitions.find(item => item.from === "active" && item.to === "pending_deletion");
  edge.preconditions = edge.preconditions.filter(item => item !== "required_evidence_and_payload_queue_transitions_commit_atomically_with_audit_and_outbox");
  assert.equal(validateLifecycleManifest(missingAtomic).valid, false);
});

test("payload purge completion also rejects cross-record, cross-owner and stale payload snapshots", () => {
  const evidence = validMetadata({
    payloadMode: "required", payloadRef: "payload:001", lifecycleState: "pending_deletion",
    revision: "rev:10", legalHold: { active: false }
  });
  const base = validPayload({ payloadState: "crypto_erased", payloadRevision: "payload-rev:10" });
  const run = (payload, overrides = {}) => validateEvidenceLifecycleTransition({
    manifest, resourceType: "payload", from: "crypto_erased", to: "purged",
    evidence, payload, expectedEvidenceRevision: "rev:10",
    expectedPayloadRevision: "payload-rev:10", ...overrides
  });
  assert.equal(run(base).valid, true);
  for (const [field, value] of [
    ["evidenceId", "evidence:other"],
    ["ownerScopeId", "owner:other"],
    ["payloadId", "payload:other"]
  ]) assert.equal(run({ ...base, [field]: value }).valid, false, field + " mismatch must fail purge completion");
  assert.equal(run(base, { expectedPayloadRevision: "payload-rev:9" }).valid, false);
  assert.equal(run(base, { expectedEvidenceRevision: "rev:9" }).valid, false);
});
