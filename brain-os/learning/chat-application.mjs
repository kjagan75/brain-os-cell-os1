import { randomUUID } from "node:crypto";
import { createCognitiveOrchestrator } from "./cognitive-orchestrator.mjs";
import { createQwenCognitiveProvider } from "./qwen-cognitive-provider.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const FEEDBACK = new Set(["useful", "incorrect", "incomplete"]);

/**
 * Compose the chat application as a thin adapter over the shared cognitive
 * runtime. It does not own a second memory, reasoning or provider lifecycle.
 */
export function createBrainOsChatApplication({
  filePath,
  openStore,
  memory,
  provider = null,
  providerOptions,
  validateCandidate,
  resolveTrustedIdentity = null,
  requireTrustedIdentity = false,
  principalId = "local-development-user",
  partitionId = "local-development-private",
  now = () => new Date().toISOString(),
  createId = randomUUID
} = {}) {
  const sharedMemory = memory ?? createSqliteBrainOsKnowledgeAccess({ filePath, openStore });
  const qwen = provider ?? (providerOptions ? createQwenCognitiveProvider({ providerOptions }) : null);
  const cognitiveRuntime = createCognitiveOrchestrator({
    memory: sharedMemory,
    provider: qwen,
    ...(validateCandidate ? { validateCandidate } : {}),
    resolveTrustedIdentity,
    requireTrustedIdentity,
    now,
    createId
  });

  function makeRequest(query, requestId = createId()) {
    if (!nonEmpty(query)) throw new TypeError("query must be a non-empty string");
    return {
      schemaVersion: 1,
      requestId,
      applicationId: "chat",
      actor: { principalId, partitionId },
      task: { type: "answer-question", input: { query: query.trim() } },
      policy: {
        allowExternalAcquisition: qwen !== null,
        allowKnowledgeRetention: qwen !== null,
        requireEvidenceForPromotion: true,
        allowedActions: []
      },
      providerPolicy: {
        mode: qwen ? "allowed" : "disabled",
        preferredProviders: qwen ? ["qwen-local"] : []
      }
    };
  }

  return {
    async answer(query, options = {}) {
      const request = makeRequest(query, options.requestId);
      const execution = await cognitiveRuntime.execute(request, { signal: options.signal });
      return { request, ...execution };
    },

    async recordFeedback({ request, result, rating, comment = "" } = {}) {
      if (!request || request.applicationId !== "chat" || !nonEmpty(request.requestId)) {
        throw new TypeError("feedback requires the original chat request");
      }
      if (!result || result.requestId !== request.requestId || !nonEmpty(result.traceId)) {
        throw new TypeError("feedback result does not match the original request");
      }
      if (!FEEDBACK.has(rating)) throw new TypeError("rating must be useful, incorrect or incomplete");
      if (typeof comment !== "string" || comment.length > 2000) throw new TypeError("feedback comment must be text of at most 2000 characters");

      const identity = resolveTrustedIdentity
        ? await resolveTrustedIdentity({ requestId: request.requestId, requestedApplicationId: "chat" })
        : { applicationId: "chat", principalId: request.actor.principalId, partitionId: request.actor.partitionId };
      if (!identity || identity.applicationId !== "chat" || !nonEmpty(identity.principalId) || !nonEmpty(identity.partitionId)) {
        throw new Error("Trusted identity resolution failed; feedback was not recorded");
      }
      const answer = typeof result.output?.answer === "string" ? result.output.answer : null;
      const taskContext = {
        taskType: "chat-feedback",
        targetRequestId: request.requestId,
        targetTraceId: result.traceId
      };
      return sharedMemory.retainInBrainOs({
        id: createId(),
        content: JSON.stringify({
          requestId: request.requestId,
          query: request.task.input.query,
          answer,
          rating,
          comment: comment.trim(),
          taskContext
        }),
        kind: "observation",
        status: "hypothesis",
        confidence: 0.5,
        tags: ["chat-feedback", rating],
        provenance: {
          sourceType: "user_input",
          sourceRef: "chat-feedback:" + request.requestId,
          recordedAt: now()
        },
        evidenceRefs: [],
        taskContext,
        scope: {
          applicationId: request.applicationId,
          principalId: identity.principalId,
          partitionId: identity.partitionId
        }
      });
    }
  };
}
