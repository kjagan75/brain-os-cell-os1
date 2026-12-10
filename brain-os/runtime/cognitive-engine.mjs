import { createGoalTask } from "./goal-task.mjs";
import { runCognitiveCycle } from "./cognitive-cycle.mjs";
import { buildDeterministicPlan } from "./deterministic-planner.mjs";

/**
 * Compose the general-purpose BRAIN-OS cognitive path:
 * goal -> evidence retrieval/assessment -> deterministic capability plan.
 *
 * The engine has no domain-specific actions and performs no execution. All
 * knowledge and capabilities are explicit host adapters. No LLM is required.
 */
export async function runCognitiveEngine({
  goal,
  constraints = [],
  successCriteria,
  taskId,
  createdAt,
  retrieveKnowledge,
  capabilities,
  registry,
  maxResults = 20
} = {}) {
  const task = createGoalTask({
    ...(taskId === undefined ? {} : { id: taskId }),
    goal,
    constraints,
    successCriteria,
    ...(createdAt === undefined ? {} : { createdAt })
  });

  if (task.status !== "ready") {
    throw new Error("general cognitive engine requires explicit success criteria");
  }
  if (typeof retrieveKnowledge !== "function") {
    throw new TypeError("retrieveKnowledge adapter is required");
  }
  if (!Array.isArray(capabilities) || capabilities.length === 0) {
    throw new TypeError("an explicit non-empty capability catalogue is required");
  }
  if (!(registry instanceof Map)) {
    throw new TypeError("registered capability map is required");
  }

  const cognition = await runCognitiveCycle({
    task,
    retrieveKnowledge,
    maxResults
  });
  const planning = buildDeterministicPlan({
    task,
    cognitive: cognition,
    capabilities,
    registry
  });

  return Object.freeze({
    schemaVersion: 1,
    engine: "brain-os-general-cognitive-engine",
    task,
    cognition,
    planning,
    stages: Object.freeze({
      goalAccepted: true,
      knowledgeRetrieved: cognition.stages.retrievalCompleted,
      evidenceAssessed: cognition.stages.evidenceAssessed,
      planGenerated: true,
      executionPerformed: false,
      completionEvaluated: false
    }),
    execution: Object.freeze({
      status: "not_started",
      reason: "V0.3.1 produces an inspectable plan only; execution requires a later separately governed increment."
    }),
    completion: Object.freeze({
      status: "not_evaluated",
      openSuccessCriteria: Object.freeze([...task.successCriteria])
    }),
    governance: Object.freeze({
      modelUsed: false,
      externalSideEffects: false,
      knowledgeSource: "host-injected-retrieval-adapter",
      actionSource: "host-declared-capabilities"
    })
  });
}
