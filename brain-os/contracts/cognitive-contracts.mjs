/**
 * Versioned, application-neutral contracts for the shared BRAIN-OS runtime.
 *
 * These contracts define the boundary only. They do not create a new memory
 * store, reasoning engine, provider, or security control plane.
 */

export const COGNITIVE_CONTRACT_VERSION = 1;

const OBJECT = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const STATUSES = new Set(["completed", "uncertain", "rejected", "failed"]);
const EPISTEMIC = new Set(["observed", "inferred", "hypothesis", "validated", "refuted", "superseded", "not_applicable"]);
const SOURCES = new Set(["direct_observation", "user_input", "experiment", "external_reference", "system_inference", "imported_knowledge"]);
const KINDS = new Set(["concept", "entity", "event", "observation", "rule", "hypothesis", "goal", "skill", "procedure", "decision", "plan", "constraint", "metric"]);
const PROVIDER_MODES = new Set(["disabled", "allowed"]);
const TRACE_OUTCOMES = new Set(["started", "completed", "skipped", "blocked", "failed"]);

function requireObject(value, label) {
  if (!OBJECT(value)) throw new TypeError(label + " must be an object");
  return value;
}
function requireString(value, label) {
  if (!nonEmpty(value)) throw new TypeError(label + " must be a non-empty string");
  return value.trim();
}
function requireEnum(value, allowed, label) {
  if (!allowed.has(value)) throw new TypeError(label + " is unsupported");
  return value;
}
function requireConfidence(value, label = "confidence") {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new TypeError(label + " must be a finite number in [0, 1]");
  }
  return value;
}
function requireStringList(value, label, { optional = false } = {}) {
  if (value === undefined && optional) return [];
  if (!Array.isArray(value)) throw new TypeError(label + " must be an array");
  const list = value.map(item => requireString(item, label));
  if (new Set(list).size !== list.length) throw new TypeError(label + " must not contain duplicates");
  return list;
}
function assertJsonValue(value, label, seen = new Set(), depth = 0) {
  if (depth > 32) throw new TypeError(label + " exceeds maximum JSON nesting depth");
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError(label + " contains a non-finite number");
    return;
  }
  if (typeof value !== "object") throw new TypeError(label + " must contain JSON-compatible values");
  if (seen.has(value)) throw new TypeError(label + " must not contain circular references");
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) assertJsonValue(item, label, seen, depth + 1);
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError(label + " must contain plain objects");
    for (const [key, item] of Object.entries(value)) {
      if (["__proto__", "prototype", "constructor"].includes(key)) throw new TypeError(label + " contains a forbidden object key");
      assertJsonValue(item, label, seen, depth + 1);
    }
  }
  seen.delete(value);
}
function requireTimestamp(value, label) {
  const timestamp = requireString(value, label);
  if (!Number.isFinite(Date.parse(timestamp)) || !/^\d{4}-\d{2}-\d{2}T/.test(timestamp)) {
    throw new TypeError(label + " must be an ISO-8601 timestamp");
  }
  return new Date(timestamp).toISOString();
}

export function validateCognitiveScope(scope) {
  requireObject(scope, "scope");
  return {
    applicationId: requireString(scope.applicationId, "scope.applicationId"),
    principalId: requireString(scope.principalId, "scope.principalId"),
    partitionId: requireString(scope.partitionId, "scope.partitionId")
  };
}

export function validateCognitivePolicy(policy) {
  requireObject(policy, "policy");
  for (const key of ["allowExternalAcquisition", "allowKnowledgeRetention", "requireEvidenceForPromotion"]) {
    if (typeof policy[key] !== "boolean") throw new TypeError("policy." + key + " must be boolean");
  }
  return {
    allowExternalAcquisition: policy.allowExternalAcquisition,
    allowKnowledgeRetention: policy.allowKnowledgeRetention,
    requireEvidenceForPromotion: policy.requireEvidenceForPromotion,
    allowedActions: requireStringList(policy.allowedActions, "policy.allowedActions", { optional: true })
  };
}

export function validateCognitiveRequest(request) {
  requireObject(request, "request");
  if (request.schemaVersion !== COGNITIVE_CONTRACT_VERSION) throw new TypeError("unsupported cognitive request schemaVersion");
  const task = requireObject(request.task, "request.task");
  const actor = requireObject(request.actor, "request.actor");
  const constraints = request.constraints ?? {};
  requireObject(constraints, "request.constraints");
  const scope = validateCognitiveScope({
    applicationId: request.applicationId,
    principalId: actor.principalId,
    partitionId: actor.partitionId
  });
  const providerPolicy = request.providerPolicy ?? { mode: "disabled", preferredProviders: [] };
  requireObject(providerPolicy, "request.providerPolicy");
  requireEnum(providerPolicy.mode, PROVIDER_MODES, "providerPolicy.mode");
  const preferredProviders = requireStringList(providerPolicy.preferredProviders, "providerPolicy.preferredProviders", { optional: true });
  if (providerPolicy.mode === "disabled" && preferredProviders.length) {
    throw new TypeError("disabled provider policy must not specify preferredProviders");
  }
  assertJsonValue(task.input, "request.task.input");
  if (task.expectedOutput !== undefined) assertJsonValue(task.expectedOutput, "request.task.expectedOutput");
  const normalized = {
    schemaVersion: COGNITIVE_CONTRACT_VERSION,
    requestId: requireString(request.requestId, "request.requestId"),
    applicationId: scope.applicationId,
    actor: { principalId: scope.principalId, partitionId: scope.partitionId },
    task: {
      type: requireString(task.type, "request.task.type"),
      input: task.input,
      ...(task.expectedOutput === undefined ? {} : { expectedOutput: task.expectedOutput })
    },
    policy: validateCognitivePolicy(request.policy),
    providerPolicy: { mode: providerPolicy.mode, preferredProviders }
  };
  if (constraints.deadlineAt !== undefined) normalized.constraints = { deadlineAt: requireTimestamp(constraints.deadlineAt, "constraints.deadlineAt") };
  else normalized.constraints = {};
  if (request.contextRef !== undefined) normalized.contextRef = requireString(request.contextRef, "request.contextRef");
  return normalized;
}

function validateProvenance(provenance, label) {
  requireObject(provenance, label);
  return {
    sourceType: requireEnum(provenance.sourceType, SOURCES, label + ".sourceType"),
    sourceRef: requireString(provenance.sourceRef, label + ".sourceRef"),
    recordedAt: requireTimestamp(provenance.recordedAt, label + ".recordedAt")
  };
}

function validateKnowledgeItem(item, index) {
  const label = "context.knowledge[" + index + "]";
  requireObject(item, label);
  return {
    knowledgeRef: requireString(item.knowledgeRef, label + ".knowledgeRef"),
    content: requireString(item.content, label + ".content"),
    kind: requireEnum(item.kind, KINDS, label + ".kind"),
    epistemicStatus: requireEnum(item.epistemicStatus, EPISTEMIC, label + ".epistemicStatus"),
    confidence: requireConfidence(item.confidence, label + ".confidence"),
    provenance: validateProvenance(item.provenance, label + ".provenance"),
    evidenceRefs: requireStringList(item.evidenceRefs, label + ".evidenceRefs", { optional: true })
  };
}

function validateEvidenceItem(item, index) {
  const label = "context.evidence[" + index + "]";
  requireObject(item, label);
  return {
    evidenceRef: requireString(item.evidenceRef, label + ".evidenceRef"),
    sourceType: requireEnum(item.sourceType, SOURCES, label + ".sourceType"),
    sourceRef: requireString(item.sourceRef, label + ".sourceRef"),
    recordedAt: requireTimestamp(item.recordedAt, label + ".recordedAt"),
    verificationStatus: requireEnum(item.verificationStatus, new Set(["unverified", "verified", "rejected"]), label + ".verificationStatus"),
    relationToClaim: requireEnum(item.relationToClaim, new Set(["supports", "contradicts", "neutral"]), label + ".relationToClaim")
  };
}

export function validateCognitiveContext(context, request) {
  requireObject(context, "context");
  const scope = validateCognitiveScope(context.scope);
  if (request) {
    const expected = validateCognitiveRequest(request);
    if (scope.applicationId !== expected.applicationId ||
        scope.principalId !== expected.actor.principalId ||
        scope.partitionId !== expected.actor.partitionId) {
      throw new TypeError("context scope does not match request scope");
    }
    if (context.requestId !== expected.requestId) throw new TypeError("context.requestId does not match request");
  }
  if (!Array.isArray(context.knowledge) || !Array.isArray(context.evidence)) {
    throw new TypeError("context.knowledge and context.evidence must be arrays");
  }
  const knowledge = context.knowledge.map(validateKnowledgeItem);
  const evidence = context.evidence.map(validateEvidenceItem);
  if (new Set(knowledge.map(item => item.knowledgeRef)).size !== knowledge.length) {
    throw new TypeError("context.knowledge contains duplicate knowledgeRef values");
  }
  if (new Set(evidence.map(item => item.evidenceRef)).size !== evidence.length) {
    throw new TypeError("context.evidence contains duplicate evidenceRef values");
  }
  return {
    schemaVersion: COGNITIVE_CONTRACT_VERSION,
    requestId: requireString(context.requestId, "context.requestId"),
    scope,
    knowledge,
    evidence,
    untrustedInputs: (context.untrustedInputs ?? []).map((item, index) => {
      const label = "context.untrustedInputs[" + index + "]";
      requireObject(item, label);
      return {
        source: requireString(item.source, label + ".source"),
        content: requireString(item.content, label + ".content"),
        trust: "untrusted"
      };
    })
  };
}

export function validateCognitiveResult(result, request) {
  requireObject(result, "result");
  if (result.schemaVersion !== COGNITIVE_CONTRACT_VERSION) throw new TypeError("unsupported cognitive result schemaVersion");
  const requestId = requireString(result.requestId, "result.requestId");
  if (request && requestId !== validateCognitiveRequest(request).requestId) throw new TypeError("result.requestId does not match request");
  assertJsonValue(result.output, "result.output");
  const normalized = {
    schemaVersion: COGNITIVE_CONTRACT_VERSION,
    requestId,
    traceId: requireString(result.traceId, "result.traceId"),
    status: requireEnum(result.status, STATUSES, "result.status"),
    epistemicStatus: requireEnum(result.epistemicStatus, EPISTEMIC, "result.epistemicStatus"),
    source: requireEnum(result.source, new Set(["shared_memory", "native", "provider", "mixed", "none"]), "result.source"),
    output: result.output,
    evidenceRefs: requireStringList(result.evidenceRefs, "result.evidenceRefs", { optional: true }),
    limitations: requireStringList(result.limitations, "result.limitations", { optional: true })
  };
  if (result.confidence !== undefined) normalized.confidence = requireConfidence(result.confidence, "result.confidence");
  return normalized;
}

export function validateCognitiveTrace(trace, request) {
  requireObject(trace, "trace");
  if (trace.schemaVersion !== COGNITIVE_CONTRACT_VERSION) throw new TypeError("unsupported cognitive trace schemaVersion");
  const requestId = requireString(trace.requestId, "trace.requestId");
  if (request && requestId !== validateCognitiveRequest(request).requestId) throw new TypeError("trace.requestId does not match request");
  if (!Array.isArray(trace.events)) throw new TypeError("trace.events must be an array");
  const events = trace.events.map((event, index) => {
    const label = "trace.events[" + index + "]";
    requireObject(event, label);
    const normalized = {
      stage: requireString(event.stage, label + ".stage"),
      outcome: requireEnum(event.outcome, TRACE_OUTCOMES, label + ".outcome"),
      timestamp: requireTimestamp(event.timestamp, label + ".timestamp")
    };
    if (event.component !== undefined) normalized.component = requireString(event.component, label + ".component");
    if (event.summary !== undefined) normalized.summary = requireString(event.summary, label + ".summary");
    if (event.durationMs !== undefined) {
      if (!Number.isFinite(event.durationMs) || event.durationMs < 0) throw new TypeError(label + ".durationMs must be non-negative");
      normalized.durationMs = event.durationMs;
    }
    // Raw prompts, user content, provider payloads, and secrets are deliberately
    // not trace fields. Record references and concise redacted summaries only.
    return normalized;
  });
  return {
    schemaVersion: COGNITIVE_CONTRACT_VERSION,
    traceId: requireString(trace.traceId, "trace.traceId"),
    requestId,
    events,
    knowledgeRefs: requireStringList(trace.knowledgeRefs, "trace.knowledgeRefs", { optional: true }),
    componentVersions: trace.componentVersions ?? {}
  };
}
