import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createBrainOsChatApplication } from "../brain-os/learning/chat-application.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "../brain-os/learning/sqlite-knowledge-access.mjs";

const QUERY = "What is the BRAIN-OS runtime demonstration?";
const ANSWER = "This response was retrieved from the shared BRAIN-OS E004.1P knowledge store.";
const SCOPE = {
  applicationId: "chat",
  principalId: "local-development-user",
  partitionId: "local-development-private"
};
const TASK_CONTEXT = {
  taskType: "answer-question",
  expectedOutput: null,
  contextRef: null
};

/**
 * Reproducible, provider-off execution through the actual shared chat adapter,
 * cognitive orchestrator, and E004.1P/E004.2B/P3 memory path.
 */
export async function runA09RuntimeDemo({ filePath } = {}) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new TypeError("filePath is required for the A0.9 runtime demo");
  }
  const databasePath = resolve(filePath);
  await mkdir(dirname(databasePath), { recursive: true });
  const memory = createSqliteBrainOsKnowledgeAccess({ filePath: databasePath });

  const existing = await memory.retrieveFromBrainOs({
    query: QUERY,
    taskContext: TASK_CONTEXT,
    scope: SCOPE
  });
  if (!existing.sufficient) {
    await memory.retainInBrainOs({
      id: "a09-shared-runtime-demo-seed",
      content: JSON.stringify({ query: QUERY, answer: ANSWER, taskContext: TASK_CONTEXT }),
      kind: "concept",
      status: "validated",
      confidence: 0.99,
      tags: ["a09-demo", "shared-runtime"],
      provenance: {
        sourceType: "experiment",
        sourceRef: "a09:reproducible-fixture",
        recordedAt: new Date().toISOString()
      },
      evidenceRefs: ["a09:fixture-setup"],
      taskContext: TASK_CONTEXT,
      scope: SCOPE
    });
  }

  const app = createBrainOsChatApplication({
    filePath: databasePath,
    principalId: SCOPE.principalId,
    partitionId: SCOPE.partitionId
  });
  const execution = await app.answer(QUERY, { requestId: "a09-runtime-demo-request" });
  return {
    demonstration: "A0.9 shared-runtime memory retrieval; deterministic fixture, no external provider",
    provider: "disabled",
    input: execution.request,
    output: execution.result,
    trace: execution.trace
  };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const filePath = process.env.BRAIN_OS_DEMO_DB_PATH ?? ".brain-os/a09-runtime-demo.sqlite";
  try {
    const report = await runA09RuntimeDemo({ filePath });
    process.stdout.write("BRAIN-OS ACTUAL EXECUTION\n");
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    if (report.output.source !== "shared_memory" || report.output.epistemicStatus !== "validated") {
      process.stderr.write("A0.9 demonstration did not retrieve the validated fixture as expected.\n");
      process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write("A0.9 runtime demonstration failed: " + error.message + "\n");
    process.exitCode = 1;
  }
}
