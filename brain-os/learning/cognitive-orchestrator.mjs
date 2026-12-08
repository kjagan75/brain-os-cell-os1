import { randomUUID } from "node:crypto";
import { COGNITIVE_CONTRACT_VERSION, validateCognitiveRequest, validateCognitiveResult, validateCognitiveTrace } from "../contracts/cognitive-contracts.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const queryFor = task => typeof task.input === "string" && nonEmpty(task.input)
  ? task.input.trim()
  : task.input && typeof task.input === "object" && nonEmpty(task.input.query)
    ? task.input.query.trim()
    : JSON.stringify(task.input);
const messageOf = error => error instanceof Error ? error.message : String(error);
const TRACE_OUTCOMES = new Set(["started", "completed", "skipped", "blocked", "failed"]);

/** One application-neutral lifecycle over the existing shared BRAIN-OS ports. */
export function createCognitiveOrchestrator({
  memory, nativeCapabilities = {}, provider = null,
  validateCandidate = async () => ({ status: "hypothesis", confidence: 0.35, evidenceRefs: [] }),
  resolveTrustedIdentity = null, requireTrustedIdentity = false,
  maxQueryChars = 16_384, maxContextChars = 32_768, maxCandidateChars = 65_536,
  now = () => new Date().toISOString(), createId = randomUUID
} = {}) {
  if (typeof memory?.retrieveFromBrainOs !== "function" || typeof memory?.retainInBrainOs !== "function") {
    throw new TypeError("memory must implement retrieveFromBrainOs and retainInBrainOs");
  }
  if (!nativeCapabilities || typeof nativeCapabilities !== "object" || Array.isArray(nativeCapabilities)) throw new TypeError("nativeCapabilities must be a task-type map");
  for (const [type, handler] of Object.entries(nativeCapabilities)) {
    if (!nonEmpty(type) || typeof handler !== "function") throw new TypeError("native capability handlers must be functions keyed by task type");
  }
  if (provider !== null && typeof provider?.generate !== "function") throw new TypeError("provider.generate must be a function");
  if (typeof validateCandidate !== "function" || typeof now !== "function" || typeof createId !== "function") throw new TypeError("validateCandidate, now and createId must be functions");
  if (resolveTrustedIdentity !== null && typeof resolveTrustedIdentity !== "function") throw new TypeError("resolveTrustedIdentity must be a function");
  if (typeof requireTrustedIdentity !== "boolean") throw new TypeError("requireTrustedIdentity must be boolean");
  if (requireTrustedIdentity && !resolveTrustedIdentity) throw new TypeError("resolveTrustedIdentity is required when requireTrustedIdentity is enabled");
  for (const [name, value, max] of [["maxQueryChars", maxQueryChars, 262_144], ["maxContextChars", maxContextChars, 262_144], ["maxCandidateChars", maxCandidateChars, 1_048_576]]) if (!Number.isInteger(value) || value < 1 || value > max) throw new RangeError(name + " is outside its permitted bounds");

  return {
    async execute(rawRequest, { signal } = {}) {
      const validatedRequest = validateCognitiveRequest(rawRequest);
      let request = validatedRequest;
      if (resolveTrustedIdentity) {
        let identity;
        try {
          identity = await resolveTrustedIdentity({ requestId: validatedRequest.requestId, requestedApplicationId: validatedRequest.applicationId, signal });
        } catch { throw new Error("Trusted identity resolution failed; execution was denied"); }
        if (!identity || !nonEmpty(identity.applicationId) || !nonEmpty(identity.principalId) || !nonEmpty(identity.partitionId)) throw new Error("Trusted identity resolver returned an incomplete identity; execution was denied");
        if (identity.applicationId !== validatedRequest.applicationId) throw new Error("Application identity is not authorised; execution was denied");
        request = { ...validatedRequest, actor: { principalId: identity.principalId.trim(), partitionId: identity.partitionId.trim() } };
      } else if (requireTrustedIdentity) throw new Error("Trusted identity is required; execution was denied");
      const traceId = createId();
      const events = [];
      const addEvent = (stage, outcome, summary, durationMs) => events.push({
        stage, outcome, timestamp: now(),
        ...(summary ? { summary } : {}),
        ...(Number.isFinite(durationMs) && durationMs >= 0 ? { durationMs } : {})
      });
      const scope = {
        applicationId: request.applicationId,
        principalId: request.actor.principalId,
        partitionId: request.actor.partitionId
      };
      const trace = knowledgeRefs => validateCognitiveTrace({
        schemaVersion: COGNITIVE_CONTRACT_VERSION, traceId, requestId: request.requestId,
        events, knowledgeRefs,
        componentVersions: { cognitiveContracts: String(COGNITIVE_CONTRACT_VERSION), memory: "E004.1P", classification: "E004.2B", retrieval: "P3" }
      }, request);
      const finish = (details, refs = []) => {
        const result = validateCognitiveResult({
          schemaVersion: COGNITIVE_CONTRACT_VERSION, requestId: request.requestId, traceId, ...details
        }, request);
        return { result, trace: trace(refs) };
      };
      addEvent("request-validation", "completed", "Request and policy contracts validated");
      if (signal?.aborted) {
        addEvent("execution", "blocked", "Request cancelled before execution");
        return finish({ status: "rejected", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Request was cancelled"] });
      }

      const query = queryFor(request.task);
      if (!nonEmpty(query) || query.length > maxQueryChars) {
        addEvent("request-validation", "blocked", "Query is empty or exceeds the configured size limit");
        return finish({ status: "rejected", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Query is empty or exceeds the configured size limit"] });
      }
      const taskContext = {
        taskType: request.task.type,
        expectedOutput: request.task.expectedOutput ?? null,
        contextRef: request.contextRef ?? null
      };
      let local;
      const refs = [];
      try {
        const start = Date.now();
        local = await memory.retrieveFromBrainOs({ query, taskContext, scope });
        addEvent("shared-memory-retrieval", "completed", "Queried scoped E004.1P/E004.2B/P3 knowledge", Date.now() - start);
        if (local?.knowledgeRef) refs.push(local.knowledgeRef);
      } catch (error) {
        addEvent("shared-memory-retrieval", "failed", "Memory retrieval failed: " + messageOf(error));
        return finish({ status: "failed", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Shared memory retrieval failed"] }, refs);
      }

      const exactValidatedMemoryHit = local?.sufficient === true && nonEmpty(local.answer) && local.epistemicStatus === "validated";
      if (exactValidatedMemoryHit && request.task.type !== "research-web") {
        addEvent("decision", "completed", "Reused an exact evidence-validated shared-memory answer");
        return finish({
          status: "completed", epistemicStatus: "validated", source: "shared_memory",
          output: { answer: local.answer }, ...(local.confidence === undefined ? {} : { confidence: local.confidence }),
          evidenceRefs: local.evidenceRefs ?? [], limitations: []
        }, refs);
      }
      if (exactValidatedMemoryHit && request.task.type === "research-web") {
        addEvent("shared-memory-retrieval", "completed", "Existing knowledge found; research task requires fresh external sources");
      } else {
        addEvent("shared-memory-retrieval", "skipped", "No exact validated answer was available");
      }

      const nativeHandler = nativeCapabilities[request.task.type];
      if (nativeHandler) {
        try {
          const start = Date.now();
          const native = await nativeHandler({
            request,
            query,
            memory: local ?? null,
            signal,
            recordEvent: (stage, outcome, summary, durationMs) => {
              if (!nonEmpty(stage) || !TRACE_OUTCOMES.has(outcome)) {
                throw new TypeError("native trace event is invalid");
              }
              addEvent(
                stage.slice(0, 80),
                outcome,
                typeof summary === "string" ? summary.slice(0, 240) : undefined,
                durationMs
              );
            }
          });
          addEvent("native-capability", native ? "completed" : "skipped", native ? "Native capability handled the task" : "Native capability declined the task", Date.now() - start);
          if (native !== null && native !== undefined) {
            return finish({
              status: native.status ?? "completed",
              epistemicStatus: native.epistemicStatus ?? "inferred",
              source: "native", output: native.output,
              ...(native.confidence === undefined ? {} : { confidence: native.confidence }),
              evidenceRefs: native.evidenceRefs ?? [], limitations: native.limitations ?? []
            }, refs);
          }
        } catch (error) {
          addEvent("native-capability", "failed", "Native capability failed: " + messageOf(error));
          return finish({ status: "failed", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Native capability failed"] }, refs);
        }
      } else addEvent("native-capability", "skipped", "No native handler is registered for this task type");

      const providerAllowed = request.providerPolicy.mode === "allowed" && request.policy.allowExternalAcquisition;
      if (!providerAllowed || !provider) {
        addEvent("provider-acquisition", "blocked", !providerAllowed ? "External acquisition disabled by policy" : "No provider adapter configured");
        return finish({
          status: "uncertain", epistemicStatus: "hypothesis", source: "none",
          output: null, evidenceRefs: [],
          limitations: ["No native capability or validated memory answer was available; external acquisition was unavailable or disallowed"]
        }, refs);
      }
      if (signal?.aborted) {
        addEvent("provider-acquisition", "blocked", "Request cancelled before provider call");
        return finish({ status: "rejected", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Request was cancelled"] }, refs);
      }

      let candidate;
      try {
        const start = Date.now();
        candidate = await provider.generate({
          requestId: request.requestId, query,
          untrustedContext: local?.relevantContext && local.relevantContext.length <= maxContextChars ? { trust: "untrusted", content: local.relevantContext } : null,
          signal
        });
        addEvent("provider-acquisition", "completed", "Provider returned an untrusted candidate", Date.now() - start);
      } catch (error) {
        addEvent("provider-acquisition", "failed", "Provider call failed: " + messageOf(error));
        return finish({ status: "failed", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["External provider failed; no answer was fabricated"] }, refs);
      }
      if (!candidate || !nonEmpty(candidate.text) || candidate.text.length > maxCandidateChars || !nonEmpty(candidate.provider) || !nonEmpty(candidate.model)) {
        addEvent("provider-acquisition", "failed", "Provider returned malformed candidate data");
        return finish({ status: "failed", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Provider returned a malformed candidate"] }, refs);
      }
      if (request.providerPolicy.preferredProviders.length && !request.providerPolicy.preferredProviders.includes(candidate.provider)) {
        addEvent("provider-acquisition", "blocked", "Provider is outside the request's allowed provider list");
        return finish({ status: "rejected", epistemicStatus: "not_applicable", source: "none", output: null, evidenceRefs: [], limitations: ["Provider is not permitted by provider policy"] }, refs);
      }

      let review;
      try { review = await validateCandidate({ query, candidate, request, memory: local ?? null }); }
      catch (error) { review = { status: "hypothesis", confidence: 0, evidenceRefs: [], error: messageOf(error) }; }
      const evidenceRefs = Array.isArray(review?.evidenceRefs) ? [...new Set(review.evidenceRefs.filter(nonEmpty))] : [];
      const validated = request.policy.requireEvidenceForPromotion && review?.status === "validated" && evidenceRefs.length > 0;
      const epistemicStatus = validated ? "validated" : "hypothesis";
      const confidence = Number.isFinite(review?.confidence) ? Math.max(0, Math.min(1, review.confidence)) : 0;
      addEvent("evidence-validation", validated ? "completed" : "blocked", validated ? "Independent evidence validation passed" : "Candidate remains a hypothesis");

      let retention = null;
      if (request.policy.allowKnowledgeRetention) {
        try {
          const payload = JSON.stringify({ query, answer: candidate.text, taskContext });
          retention = await memory.retainInBrainOs({
            id: createId(), content: payload, query, answer: candidate.text, taskContext, scope,
            kind: "hypothesis", status: validated ? "validated" : "hypothesis", confidence,
            tags: ["cognitive-runtime", candidate.provider, "model:" + candidate.model],
            provenance: { sourceType: "external_reference", sourceRef: "provider:" + candidate.provider + ":model:" + candidate.model, recordedAt: now() },
            evidenceRefs: validated ? evidenceRefs : [], validationReview: review?.review ?? null
          });
          addEvent("knowledge-retention", retention?.stored ? "completed" : "failed", retention?.stored ? "Candidate retained in shared E004.1P store" : "Retention did not complete");
        } catch (error) {
          retention = { stored: false, error: messageOf(error) };
          addEvent("knowledge-retention", "failed", "Knowledge retention failed");
        }
      } else addEvent("knowledge-retention", "skipped", "Retention disabled by request policy");

      return finish({
        status: "completed", epistemicStatus, source: "provider",
        output: { answer: candidate.text, provider: candidate.provider, model: candidate.model, retention },
        confidence, evidenceRefs: validated ? evidenceRefs : [],
        limitations: validated ? [] : ["Provider output is an unvalidated hypothesis"]
      }, refs);
    }
  };
}
