import { runCognitiveEngine } from "./cognitive-engine.mjs";
import { evaluateCognitiveResult } from "./cognitive-result.mjs";
import { runBoundedExecution } from "./bounded-executor.mjs";

/**
 * Compose a safe, inspectable task loop over the existing BRAIN-OS contracts.
 *
 * This increment intentionally stops at a dry-run preview. It never invokes
 * registered action adapters, never obtains or infers execution approval, and
 * never claims task completion. Consequential execution remains a separate,
 * explicitly authorised operation.
 */
export async function runSafeTaskLoop({
  goal,
  constraints = [],
  successCriteria,
  taskId,
  createdAt,
  retrieveKnowledge,
  assessCriterion,
  capabilities,
  registry,
  maxResults = 20,
  maxActions = 20,
  timeoutMs = 5_000
} = {}) {
  const cognitiveResult = await runCognitiveEngine({
    goal,
    constraints,
    successCriteria,
    ...(taskId === undefined ? {} : { taskId }),
    ...(createdAt === undefined ? {} : { createdAt }),
    retrieveKnowledge,
    capabilities,
    registry,
    maxResults
  });

  const readiness = await evaluateCognitiveResult({
    cognitiveResult,
    retrieveKnowledge,
    assessCriterion
  });

  // Deliberately hard-coded: callers cannot switch this composition path to execute.
  const executionPreview = await runBoundedExecution({
    plan: cognitiveResult.planning.plan,
    registry,
    policy: {
      mode: "dry_run",
      maxActions,
      timeoutMs
    }
  });

  const ready = readiness.readiness === "ready_for_execution";
  return Object.freeze({
    schemaVersion: 1,
    loop: "brain-os.safe-task-loop.v1",
    task: cognitiveResult.task,
    cognition: cognitiveResult.cognition,
    planning: cognitiveResult.planning,
    readiness,
    executionPreview,
    status: ready ? "dry_run_ready_for_review" : "dry_run_held_for_evidence",
    stages: Object.freeze({
      goalAccepted: true,
      knowledgeRetrieved: cognitiveResult.stages.knowledgeRetrieved,
      evidenceAssessed: cognitiveResult.stages.evidenceAssessed,
      planGenerated: true,
      readinessEvaluated: true,
      dryRunPreviewGenerated: true,
      actionExecutionPerformed: false,
      completionEvaluated: false
    }),
    taskCompletion: Object.freeze({
      status: "not_verified",
      verified: false,
      reason: "A dry-run preview does not execute actions or prove that success criteria were achieved."
    }),
    governance: Object.freeze({
      executionMode: "dry_run",
      actionAdaptersInvoked: false,
      executionApprovalObtained: false,
      externalSideEffects: false,
      completionClaimed: false,
      modelUsed: false
    })
  });
}
