/**
 * Contract-level semantic validators for the NLCI-008 evidence design.
 * These functions validate supplied data only; they do not authorize actions,
 * perform persistence, or replace transactional enforcement in the service.
 */
const REQUIRED_AUDIT_PRECONDITION = "mandatory_audit_transaction_commits";
const HOLD_RECHECK_PRECONDITION = "legal_hold_rechecked_against_expected_evidence_revision_inside_same_sqlite_write_transaction";
const PURGE_COMPLETION_TARGETS = new Set(["crypto_erased", "purged"]);
const PURGE_QUEUE_GATE_PRECONDITION = "deletion_request_is_non_executable_while_legal_hold_active_and_worker_must_recheck_hold_before_destructive_work";
const PURGE_QUEUE_SIDE_EFFECT = "enqueue_non_executable_purge_request_only_no_key_or_ciphertext_deletion";
const PURGE_QUEUE_ATOMIC_PRECONDITION = "required_evidence_and_payload_queue_transitions_commit_atomically_with_audit_and_outbox";
const PURGE_QUEUE_SIDE_EFFECTS = Object.freeze(["deny_payload_release", PURGE_QUEUE_SIDE_EFFECT]);

function fail(message) {
  return { valid: false, errors: [message] };
}

export function validateLifecycleManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object") return fail("manifest must be an object");

  for (const resourceType of ["evidence", "payload"]) {
    const machine = manifest[resourceType];
    if (!machine || typeof machine !== "object") {
      errors.push(`${resourceType} state machine is missing`);
      continue;
    }
    const states = machine.states;
    const initial = machine.initialStates;
    const terminal = machine.terminalStates;
    const transitions = machine.transitions;
    if (!Array.isArray(states) || states.length === 0 || states.some(s => typeof s !== "string" || !s) ||
        new Set(states).size !== states.length) {
      errors.push(`${resourceType} states must be a non-empty unique string list`);
      continue;
    }
    const stateSet = new Set(states);
    if (!Array.isArray(initial) || initial.length === 0 || new Set(initial).size !== initial.length ||
        initial.some(s => !stateSet.has(s))) {
      errors.push(`${resourceType} initial states must be unique declared states`);
    }
    if (!Array.isArray(terminal) || new Set(terminal).size !== terminal.length ||
        terminal.some(s => !stateSet.has(s))) {
      errors.push(`${resourceType} terminal states must be unique declared states`);
    }
    if (!Array.isArray(transitions)) {
      errors.push(`${resourceType} transitions must be an array`);
      continue;
    }
    const edges = new Set();
    for (const [index, edge] of transitions.entries()) {
      if (!edge || typeof edge !== "object") {
        errors.push(`${resourceType} transition[${index}] must be an object`);
        continue;
      }
      if (!stateSet.has(edge.from)) errors.push(`${resourceType} transition[${index}] has undeclared source: ${edge.from}`);
      if (!stateSet.has(edge.to)) errors.push(`${resourceType} transition[${index}] has undeclared destination: ${edge.to}`);
      if (Array.isArray(terminal) && terminal.includes(edge.from)) {
        errors.push(`${resourceType} terminal state has outgoing edge: ${edge.from}->${edge.to}`);
      }
      const key = `${edge.from}\u0000${edge.to}`;
      if (edges.has(key)) errors.push(`${resourceType} duplicate transition: ${edge.from}->${edge.to}`);
      edges.add(key);
      if (!edge.auditEvent) errors.push(`${resourceType} transition[${index}] lacks auditEvent`);
      if (!Array.isArray(edge.preconditions) || !edge.preconditions.includes(REQUIRED_AUDIT_PRECONDITION)) {
        errors.push(`${resourceType} transition[${index}] lacks mandatory audit precondition`);
      }
      const queuesPurge = resourceType === "payload" && edge.to === "purge_pending" ||
        resourceType === "evidence" && edge.to === "pending_deletion";
      if (queuesPurge && (!Array.isArray(edge.preconditions) ||
          !edge.preconditions.includes(PURGE_QUEUE_GATE_PRECONDITION) ||
          !edge.preconditions.includes(PURGE_QUEUE_ATOMIC_PRECONDITION) ||
          !Array.isArray(edge.sideEffects) ||
          edge.sideEffects.length !== PURGE_QUEUE_SIDE_EFFECTS.length ||
          PURGE_QUEUE_SIDE_EFFECTS.some(effect => !edge.sideEffects.includes(effect)))) {
        errors.push(resourceType + " transition[" + index + "] queues purge without the exact atomic, non-executable queue contract");
      }
      const completesPurge = resourceType === "payload" && PURGE_COMPLETION_TARGETS.has(edge.to) ||
        resourceType === "evidence" && edge.to === "deleted_tombstone";
      if (completesPurge && (!Array.isArray(edge.preconditions) ||
          !edge.preconditions.includes("legal_hold_inactive") ||
          !edge.preconditions.includes(HOLD_RECHECK_PRECONDITION))) {
        errors.push(`${resourceType} transition[${index}] completes purge without transactional legal-hold recheck`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

const PAIR_COMPATIBILITY_V1 = Object.freeze({
  pending: Object.freeze(["staged", "encrypted_unverified", "verified_quarantined"]),
  active: Object.freeze(["available"]),
  restricted: Object.freeze(["restricted", "purge_pending", "crypto_erased", "purged"]),
  pending_deletion: Object.freeze(["purge_pending", "crypto_erased", "purged"]),
  failed: Object.freeze(["failed", "purge_pending", "purged"]),
  deleted_tombstone: Object.freeze(["purged"])
});

/**
 * Builds a pair validator from the canonical, already schema-validated manifest.
 * Fail closed when any manifest state lacks an explicit compatibility rule.
 */
export function createEvidencePayloadPairValidator(manifest) {
  const graph = validateLifecycleManifest(manifest);
  if (!graph.valid) throw new TypeError("invalid lifecycle manifest: " + graph.errors.join("; "));
  const evidenceStates = new Set(manifest.evidence.states);
  const payloadStates = new Set(manifest.payload.states);
  const compatibilityKeys = new Set(Object.keys(PAIR_COMPATIBILITY_V1));
  if (evidenceStates.size !== compatibilityKeys.size ||
      [...evidenceStates].some(state => !compatibilityKeys.has(state))) {
    throw new TypeError("every manifest evidence state must have an explicit pair-compatibility rule");
  }
  const explicitlyHandledPayloadStates = new Set(["not_present", ...Object.values(PAIR_COMPATIBILITY_V1).flat()]);
  if (payloadStates.size !== explicitlyHandledPayloadStates.size ||
      [...payloadStates].some(state => !explicitlyHandledPayloadStates.has(state))) {
    throw new TypeError("every manifest payload state must have an explicit pair-compatibility rule");
  }
  const compatible = new Map(Object.entries(PAIR_COMPATIBILITY_V1).map(
    ([state, allowed]) => [state, new Set(allowed)]
  ));

  return function validatePair(evidence, payload = null) {
    const errors = [];
    if (!evidence || typeof evidence !== "object") return fail("evidence metadata must be an object");
    if (!evidenceStates.has(evidence.lifecycleState)) errors.push("unknown evidence lifecycleState");
    if (!["required", "metadata_only"].includes(evidence.payloadMode)) errors.push("unknown payloadMode");
    const holdActive = evidence.legalHold?.active === true;
    if (holdActive && evidence.lifecycleState === "deleted_tombstone") {
      errors.push("active legal hold blocks evidence tombstoning");
    }

    if (evidence.payloadMode === "metadata_only") {
      if (evidence.payloadRef !== undefined) errors.push("metadata_only evidence must not have payloadRef");
      if (payload && payload.payloadState !== "not_present") errors.push("metadata_only evidence cannot be associated with a payload other than not_present");
      if (payload && payload.evidenceId !== evidence.evidenceId) errors.push("payload evidenceId does not match evidenceId");
      if (payload && payload.ownerScopeId !== evidence.ownerScopeId) errors.push("payload ownerScopeId does not match evidence ownerScopeId");
      if (payload && holdActive && PURGE_COMPLETION_TARGETS.has(payload.payloadState)) {
        errors.push("active legal hold blocks payload purge completion");
      }
      return { valid: errors.length === 0, errors };
    }

    if (!payload) return fail("required-payload evidence must have a payload record");
    if (!payloadStates.has(payload.payloadState)) errors.push("unknown payloadState");
    if (payload.evidenceId !== evidence.evidenceId) errors.push("payload evidenceId does not match evidenceId");
    if (payload.ownerScopeId !== evidence.ownerScopeId) errors.push("payload ownerScopeId does not match evidence ownerScopeId");
    if (!evidence.payloadRef || payload.payloadId !== evidence.payloadRef) errors.push("payloadId does not match evidence payloadRef");
    if (holdActive && PURGE_COMPLETION_TARGETS.has(payload.payloadState)) {
      errors.push("active legal hold blocks payload crypto-erasure and purge completion");
    }
    const allowed = compatible.get(evidence.lifecycleState);
    if (allowed && payloadStates.has(payload.payloadState) && !allowed.has(payload.payloadState)) {
      errors.push(`incompatible lifecycle pair: evidence=${evidence.lifecycleState}, payload=${payload.payloadState}`);
    }
    return { valid: errors.length === 0, errors };
  };
}

/**
 * Validates a destructive transition against a fresh evidence snapshot.
 * The service must perform the revision comparison, hold recheck, transition,
 * audit acceptance and lifecycle write in one SQLite write transaction.
 */
export function validateEvidenceLifecycleTransition({
  manifest, resourceType, from, to, evidence, payload = null,
  expectedEvidenceRevision, expectedPayloadRevision, pairedTransition = null
}) {
  const errors = [];
  const graph = validateLifecycleManifest(manifest);
  if (!graph.valid) return { valid: false, errors: ["invalid lifecycle manifest", ...graph.errors] };
  const machine = manifest?.[resourceType];
  const edge = machine?.transitions?.find(item => item.from === from && item.to === to);
  if (!edge) return fail(`unlisted ${resourceType} transition ${from} -> ${to}`);
  if (!edge.preconditions?.includes(REQUIRED_AUDIT_PRECONDITION)) errors.push("transition lacks mandatory audit commit");
  if (resourceType === "evidence" && evidence?.lifecycleState !== from) errors.push("evidence current state does not match transition source");
  if (resourceType === "payload" && payload?.payloadState !== from) errors.push("payload current state does not match transition source");

  const queuesPurge = resourceType === "payload" && to === "purge_pending" ||
    resourceType === "evidence" && to === "pending_deletion";
  if (queuesPurge) {
    if (!edge.preconditions?.includes(PURGE_QUEUE_GATE_PRECONDITION) ||
        !edge.preconditions?.includes(PURGE_QUEUE_ATOMIC_PRECONDITION) ||
        !Array.isArray(edge.sideEffects) ||
        edge.sideEffects.length !== PURGE_QUEUE_SIDE_EFFECTS.length ||
        PURGE_QUEUE_SIDE_EFFECTS.some(effect => !edge.sideEffects.includes(effect))) {
      errors.push("purge request violates the exact non-executable queue side-effect contract");
    }
    if (!evidence || typeof evidence !== "object") errors.push("purge request requires current evidence snapshot");
    if (expectedEvidenceRevision !== evidence?.revision) errors.push("purge request evidence revision is missing or stale");
    if (!evidence || typeof evidence !== "object") return { valid: false, errors };
    const pairValidator = createEvidencePayloadPairValidator(manifest);
    const currentPair = pairValidator(evidence, payload);
    if (!currentPair.valid) errors.push("current evidence/payload pair invalid for purge request: " + currentPair.errors.join("; "));
    if (evidence.payloadMode === "required") {
      if (!payload || typeof payload !== "object") errors.push("required-payload queue operation requires both resource snapshots");
      if (!pairedTransition || !["evidence", "payload"].includes(pairedTransition.resourceType) ||
          pairedTransition.resourceType === resourceType) {
        errors.push("required-payload queue operation requires the counterpart resource transition");
      } else {
        const pairedEdge = manifest[pairedTransition.resourceType]?.transitions?.find(item =>
          item.from === pairedTransition.from && item.to === pairedTransition.to);
        if (!pairedEdge || !pairedEdge.preconditions?.includes(PURGE_QUEUE_GATE_PRECONDITION) ||
            !pairedEdge.preconditions?.includes(PURGE_QUEUE_ATOMIC_PRECONDITION) ||
            !Array.isArray(pairedEdge.sideEffects) ||
            pairedEdge.sideEffects.length !== PURGE_QUEUE_SIDE_EFFECTS.length ||
            PURGE_QUEUE_SIDE_EFFECTS.some(effect => !pairedEdge.sideEffects.includes(effect))) {
          errors.push("counterpart resource transition is not a valid atomic queue edge");
        }
        const evidenceEdge = resourceType === "evidence" ? edge : pairedEdge;
        const payloadEdge = resourceType === "payload" ? edge : pairedEdge;
        const evidenceFrom = resourceType === "evidence" ? from : pairedTransition.from;
        const evidenceTo = resourceType === "evidence" ? to : pairedTransition.to;
        const payloadFrom = resourceType === "payload" ? from : pairedTransition.from;
        const payloadTo = resourceType === "payload" ? to : pairedTransition.to;
        if (!evidenceEdge || evidenceEdge.to !== "pending_deletion" ||
            !payloadEdge || payloadEdge.to !== "purge_pending") {
          errors.push("paired queue operation must move evidence to pending_deletion and payload to purge_pending");
        }
        if (evidence?.lifecycleState !== evidenceFrom || payload?.payloadState !== payloadFrom) {
          errors.push("paired queue operation source states do not match both snapshots");
        }
        if (!expectedPayloadRevision || expectedPayloadRevision !== payload?.payloadRevision) {
          errors.push("purge request payload revision is missing or stale");
        }
        const resultingPair = pairValidator(
          { ...evidence, lifecycleState: evidenceTo },
          { ...payload, payloadState: payloadTo }
        );
        if (!resultingPair.valid) errors.push("resulting evidence/payload pair invalid: " + resultingPair.errors.join("; "));
      }
    } else {
      if (resourceType !== "evidence" || pairedTransition) errors.push("metadata-only queueing is an evidence-only transition");
      const resultingPair = pairValidator({ ...evidence, lifecycleState: to }, null);
      if (!resultingPair.valid) errors.push("resulting metadata-only evidence state invalid: " + resultingPair.errors.join("; "));
    }
  }

  const completesPurge = resourceType === "payload" && PURGE_COMPLETION_TARGETS.has(to) ||
    resourceType === "evidence" && to === "deleted_tombstone";
  if (completesPurge) {
    if (!evidence || typeof evidence !== "object") errors.push("purge completion requires current evidence snapshot");
    else {
      if (evidence.legalHold?.active !== false) errors.push("purge completion requires legal hold to be explicitly inactive");
      if (!expectedEvidenceRevision || expectedEvidenceRevision !== evidence.revision) {
        errors.push("evidence revision changed or was not supplied; re-read and retry purge transition");
      }
    }
    if (!payload || typeof payload !== "object") {
      if (!(resourceType === "evidence" && evidence?.payloadMode === "metadata_only")) {
        errors.push("destructive transition requires the associated payload snapshot");
      } else {
        const pair = createEvidencePayloadPairValidator(manifest)(evidence, null);
        if (!pair.valid) errors.push("evidence/payload pair invalid: " + pair.errors.join("; "));
      }
    } else {
      if (!evidence || payload.evidenceId !== evidence.evidenceId) errors.push("payload evidenceId does not match evidence snapshot");
      if (!evidence || payload.ownerScopeId !== evidence.ownerScopeId) errors.push("payload ownerScopeId does not match evidence snapshot");
      if (!evidence?.payloadRef || payload.payloadId !== evidence.payloadRef) errors.push("payloadId does not match evidence payloadRef");
      if (resourceType === "payload") {
        if (!expectedPayloadRevision || expectedPayloadRevision !== payload.payloadRevision) {
          errors.push("payload revision changed or was not supplied; re-read and retry destructive transition");
        }
      }
      const pairValidator = createEvidencePayloadPairValidator(manifest);
      const pair = pairValidator(evidence, payload);
      if (!pair.valid) errors.push("evidence/payload pair invalid: " + pair.errors.join("; "));
    }
  }

  if (resourceType === "evidence" && to === "deleted_tombstone" && evidence?.payloadMode === "required" &&
      payload?.payloadState !== "purged") {
    errors.push("evidence tombstone requires required payload to be purged");
  }
  return { valid: errors.length === 0, errors };
}
