/**
 * Contract-level semantic validators for the NLCI-008 evidence design.
 * These functions validate supplied data only; they do not authorize actions,
 * perform persistence, or replace transactional enforcement in the service.
 */
const REQUIRED_AUDIT_PRECONDITION = "mandatory_audit_transaction_commits";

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
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates a metadata/payload pair. Pass null for a payload resource that
 * does not exist. A metadata-only record may have no payload or a not_present
 * placeholder, but can never be linked to an available payload.
 */
export function validateEvidencePayloadPair(evidence, payload = null) {
  const errors = [];
  if (!evidence || typeof evidence !== "object") return fail("evidence metadata must be an object");
  const evidenceStates = new Set(["pending", "active", "restricted", "pending_deletion", "failed", "deleted_tombstone"]);
  const payloadStates = new Set(["not_present", "staged", "encrypted_unverified", "verified_quarantined", "available", "failed", "purge_pending", "crypto_erased", "purged"]);
  if (!evidenceStates.has(evidence.lifecycleState)) errors.push("unknown evidence lifecycleState");
  if (!["required", "metadata_only"].includes(evidence.payloadMode)) errors.push("unknown payloadMode");

  if (evidence.payloadMode === "metadata_only") {
    if (evidence.payloadRef !== undefined) errors.push("metadata_only evidence must not have payloadRef");
    if (payload && payload.payloadState !== "not_present") errors.push("metadata_only evidence cannot be associated with a payload other than not_present");
    if (payload && payload.evidenceId !== evidence.evidenceId) errors.push("payload evidenceId does not match evidenceId");
    if (payload && payload.ownerScopeId !== evidence.ownerScopeId) errors.push("payload ownerScopeId does not match evidence ownerScopeId");
    return { valid: errors.length === 0, errors };
  }

  if (!payload) return fail("required-payload evidence must have a payload record");
  if (!payloadStates.has(payload.payloadState)) errors.push("unknown payloadState");
  if (payload.evidenceId !== evidence.evidenceId) errors.push("payload evidenceId does not match evidenceId");
  if (payload.ownerScopeId !== evidence.ownerScopeId) errors.push("payload ownerScopeId does not match evidence ownerScopeId");
  if (!evidence.payloadRef || payload.payloadId !== evidence.payloadRef) errors.push("payloadId does not match evidence payloadRef");

  const compatible = {
    pending: new Set(["staged", "encrypted_unverified", "verified_quarantined"]),
    active: new Set(["available"]),
    restricted: new Set(["restricted", "purge_pending", "crypto_erased", "purged"]),
    pending_deletion: new Set(["purge_pending", "crypto_erased", "purged"]),
    failed: new Set(["failed", "purge_pending", "purged"]),
    deleted_tombstone: new Set(["purged"])
  };
  if (evidenceStates.has(evidence.lifecycleState) && payloadStates.has(payload.payloadState) &&
      !compatible[evidence.lifecycleState].has(payload.payloadState)) {
    errors.push(`incompatible lifecycle pair: evidence=${evidence.lifecycleState}, payload=${payload.payloadState}`);
  }
  return { valid: errors.length === 0, errors };
}
