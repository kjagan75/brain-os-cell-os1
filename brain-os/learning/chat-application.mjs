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
  nativeCapabilities = {},
  applicationId = "chat",
  resolveTrustedIdentity = null,
  requireTrustedIdentity = false,
  principalId = "local-development-user",
  partitionId = "local-development-private",
  now = () => new Date().toISOString(),
  createId = randomUUID
} = {}) {
  if (!nonEmpty(applicationId) || applicationId.length > 128) throw new TypeError("applicationId must be non-empty and at most 128 characters");
  const sharedMemory = memory ?? createSqliteBrainOsKnowledgeAccess({ filePath, openStore });
  const qwen = provider ?? (providerOptions ? createQwenCognitiveProvider({ providerOptions }) : null);
  const cognitiveRuntime = createCognitiveOrchestrator({
    memory: sharedMemory,
    provider: qwen,
    nativeCapabilities,
    ...(validateCandidate ? { validateCandidate } : {}),
    resolveTrustedIdentity,
    requireTrustedIdentity,
    now,
    createId
  });

  function makeRequest(query, requestId = createId(), taskType = "answer-question", allowExternalAcquisition = qwen !== null, extraInput = {}) {
    if (!nonEmpty(query)) throw new TypeError("query must be a non-empty string");
    const isResearch = taskType === "research-web";
    return {
      schemaVersion: 1,
      requestId,
      applicationId,
      actor: { principalId, partitionId },
      task: { type: taskType, input: { query: query.trim(), ...extraInput } },
      policy: {
        allowExternalAcquisition: isResearch ? allowExternalAcquisition : qwen !== null,
        allowKnowledgeRetention: isResearch ? false : qwen !== null,
        requireEvidenceForPromotion: true,
        allowedActions: []
      },
      providerPolicy: {
        mode: isResearch || !qwen ? "disabled" : "allowed",
        preferredProviders: isResearch || !qwen ? [] : [nonEmpty(qwen.providerId) ? qwen.providerId : "qwen-local"]
      }
    };
  }

  return {
    async answer(query, options = {}) {
      const request = makeRequest(query, options.requestId);
      const execution = await cognitiveRuntime.execute(request, { signal: options.signal });
      return { request, ...execution };
    },

    async research(query, options = {}) {
      if (options.candidateClaim !== undefined &&
          (!nonEmpty(options.candidateClaim) || options.candidateClaim.length > 16_384)) {
        throw new TypeError("candidateClaim must be non-empty text of at most 16384 characters");
      }
      const extraInput = options.candidateClaim === undefined
        ? {}
        : { candidateClaim: options.candidateClaim.trim() };
      const request = makeRequest(
        query,
        options.requestId,
        "research-web",
        options.allowExternalAcquisition !== false,
        extraInput
      );
      const execution = await cognitiveRuntime.execute(request, { signal: options.signal });
      return { request, ...execution };
    },

    async recordFeedback({ request, result, rating, comment = "" } = {}) {
      if (!request || request.applicationId !== applicationId || !nonEmpty(request.requestId)) {
        throw new TypeError("feedback requires the original chat request");
      }
      if (!result || result.requestId !== request.requestId || !nonEmpty(result.traceId)) {
        throw new TypeError("feedback result does not match the original request");
      }
      if (!FEEDBACK.has(rating)) throw new TypeError("rating must be useful, incorrect or incomplete");
      if (typeof comment !== "string" || comment.length > 2000) throw new TypeError("feedback comment must be text of at most 2000 characters");

      const identity = resolveTrustedIdentity
        ? await resolveTrustedIdentity({ requestId: request.requestId, requestedApplicationId: applicationId })
        : { applicationId, principalId: request.actor.principalId, partitionId: request.actor.partitionId };
      if (!identity || identity.applicationId !== applicationId || !nonEmpty(identity.principalId) || !nonEmpty(identity.partitionId)) {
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
    },

    /**
     * Turn one stored feedback observation into a candidate revision.
     * Feedback is used only to locate the original task and is never supplied
     * as evidence to the independent candidate validator.
     */
    async learnFromFeedback({ feedbackRef, candidateText, candidateAnswer } = {}) {
      if (!nonEmpty(feedbackRef)) throw new TypeError("feedbackRef is required");
      if (!nonEmpty(candidateText) || candidateText.length > 16_384) {
        throw new TypeError("candidateText must be non-empty and at most 16384 characters");
      }
      if (candidateAnswer !== undefined && (!nonEmpty(candidateAnswer) || candidateAnswer.length > 16_384)) {
        throw new TypeError("candidateAnswer must be non-empty and at most 16384 characters when supplied");
      }
      if (typeof sharedMemory.getById !== "function" || typeof sharedMemory.findFeedbackRevision !== "function") {
        throw new Error("memory adapter does not support scoped feedback learning");
      }
      const identity = resolveTrustedIdentity
        ? await resolveTrustedIdentity({ requestId: feedbackRef, requestedApplicationId: applicationId })
        : { applicationId, principalId, partitionId };
      if (!identity || identity.applicationId !== applicationId || !nonEmpty(identity.principalId) || !nonEmpty(identity.partitionId)) {
        throw new Error("Trusted identity resolution failed; learning was denied");
      }
      const scope = {
        applicationId,
        principalId: identity.principalId,
        partitionId: identity.partitionId
      };
      const feedbackRow = await sharedMemory.getById({ id: feedbackRef, scope });
      if (!feedbackRow || feedbackRow.metadata?.kind !== "observation" ||
          feedbackRow.metadata?.provenance?.sourceType !== "user_input") {
        throw new Error("feedback observation was not found in the authenticated scope");
      }
      let observation;
      try { observation = JSON.parse(feedbackRow.content); }
      catch { throw new Error("feedback observation is malformed"); }
      if (observation?.taskContext?.taskType !== "chat-feedback" ||
          !FEEDBACK.has(observation.rating) ||
          !nonEmpty(observation.requestId) || !nonEmpty(observation.query)) {
        throw new Error("record is not a valid chat feedback observation");
      }

      const previousRevision = await sharedMemory.findFeedbackRevision({ feedbackRef, scope });
      if (previousRevision) {
        return {
          status: "duplicate",
          epistemicStatus: previousRevision.metadata.status,
          knowledgeRef: previousRevision.id,
          evidenceRefs: previousRevision.metadata.evidenceRefs ?? [],
          limitations: ["This feedback observation has already been processed; submit new feedback to create another revision"]
        };
      }

      // Deliberately pass only the task query and proposed answer to validation.
      // The feedback comment/rating is not an evidence source and is not passed
      // to the resolver, verifier or evaluator.
      const candidate = {
        provider: "feedback-candidate",
        model: "user-supplied-revision",
        requestId: observation.requestId,
        text: candidateText.trim()
      };
      let review = { status: "hypothesis", confidence: 0, evidenceRefs: [], review: { outcome: "no_independent_validator" } };
      if (typeof validateCandidate === "function") {
        try {
          review = await validateCandidate({ query: observation.query, candidate });
        } catch (error) {
          review = {
            status: "hypothesis", confidence: 0, evidenceRefs: [],
            review: { outcome: "validator_failed", reason: error instanceof Error ? error.message : String(error) }
          };
        }
      }
      const suppliedRefs = Array.isArray(review?.evidenceRefs)
        ? [...new Set(review.evidenceRefs.filter(nonEmpty))]
        : [];
      const evidenceRefs = suppliedRefs.filter(ref =>
        ref !== feedbackRef && !ref.toLocaleLowerCase().startsWith("chat-feedback:")
      );
      const confidence = Number.isFinite(review?.confidence)
        ? Math.max(0, Math.min(1, review.confidence))
        : 0;
      const canonicalAnswer = nonEmpty(review?.canonicalAnswer) ? review.canonicalAnswer.trim() : candidateText.trim();
      const requestedAnswer = candidateAnswer === undefined ? canonicalAnswer : candidateAnswer.trim();
      const answerMatchesValidation = requestedAnswer === canonicalAnswer;
      const validated = review?.status === "validated" && evidenceRefs.length > 0 && confidence >= 0.8 && answerMatchesValidation;
      const answerToRetain = validated ? canonicalAnswer : requestedAnswer;
      const taskContext = { taskType: "answer-question", expectedOutput: null, contextRef: null };
      const retained = await sharedMemory.retainInBrainOs({
        id: createId(),
        content: JSON.stringify({ query: observation.query, answer: answerToRetain, taskContext }),
        query: observation.query,
        answer: answerToRetain,
        taskContext,
        scope,
        kind: "concept",
        status: validated ? "validated" : "hypothesis",
        confidence: validated ? confidence : Math.min(confidence, 0.79),
        tags: ["controlled-learning", "feedback-revision"],
        provenance: {
          sourceType: validated ? "external_reference" : "user_input",
          sourceRef: "feedback-revision:" + feedbackRef,
          recordedAt: now()
        },
        evidenceRefs: validated ? evidenceRefs : [],
        validationReview: review?.review ?? null,
        learningLineage: {
          feedbackRef,
          originalRequestId: observation.requestId,
          feedbackRating: observation.rating,
          priorAnswerPresent: typeof observation.answer === "string"
        }
      });
      return {
        status: validated ? "promoted" : "hypothesis",
        answer: answerToRetain,
        epistemicStatus: validated ? "validated" : "hypothesis",
        knowledgeRef: retained.knowledgeRef,
        evidenceRefs: validated ? evidenceRefs : [],
        validationReview: review?.review ?? null,
        limitations: validated ? [] : ["Candidate retained as a hypothesis; independent evidence validation did not pass"]
      };
    }
  };
}
