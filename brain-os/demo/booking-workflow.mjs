import { createGoalTask } from "../runtime/goal-task.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";
import { runCognitiveCycle } from "../runtime/cognitive-cycle.mjs";
import { buildDeterministicPlan } from "../runtime/deterministic-planner.mjs";
import { createSqliteKnowledgeRetriever } from "../runtime/sqlite-knowledge-retriever.mjs";
import { createActionRegistry } from "../runtime/bounded-executor.mjs";
import { executeBookingPlanWithApproval } from "./booking-approval.mjs";
import { evaluateTaskAndPlanRecovery } from "../runtime/task-evaluator.mjs";

const taskFor = bookingId => createGoalTask({
  id: "booking-task:" + bookingId,
  goal: "Create a booking and verify its persistence and confirmation",
  constraints: ["bookingId=" + bookingId, "Use the local synthetic booking adapter only", "Persist before emitting confirmation"],
  successCriteria: [
    "Booking record is persisted in SQLite",
    "Confirmation event is emitted after persistence"
  ],
  createdAt: "2026-12-09T12:00:00.000Z"
});

function asStoreOptions(record) {
  const normalized = normalizeKnowledgeRecord(record);
  return {
    id: normalized.id,
    content: normalized.content,
    createdAt: normalized.provenance.recordedAt,
    metadata: {
      kind: normalized.kind, status: normalized.status, confidence: normalized.confidence,
      tags: normalized.tags, provenance: normalized.provenance, evidenceRefs: normalized.evidenceRefs
    }
  };
}

async function ensureKnowledge(store, record) {
  const options = asStoreOptions(record);
  const existing = store.get(options.id);
  if (existing) {
    if (existing.content !== options.content ||
        JSON.stringify(existing.metadata) !== JSON.stringify(options.metadata)) {
      throw new Error("persistent knowledge ID conflicts with existing content: " + options.id);
    }
    return existing;
  }
  return store.add(options);
}

function observedRecord({ id, content, kind, bookingId, runId, recordedAt }) {
  return {
    id, content, kind, status: "observed", confidence: 1,
    tags: ["booking", bookingId],
    provenance: { sourceType: "experiment", sourceRef: runId, recordedAt },
    evidenceRefs: []
  };
}

function memorySnapshot() {
  const usage = process.memoryUsage();
  return {
    rssBytes: usage.rss,
    heapUsedBytes: usage.heapUsed,
    heapTotalBytes: usage.heapTotal,
    externalBytes: usage.external,
    arrayBuffersBytes: usage.arrayBuffers
  };
}

function verifiedRecord({ id, content, kind, bookingId, runId, recordedAt, evidenceRef }) {
  return {
    id, content, kind, status: "validated", confidence: 1,
    tags: ["booking", bookingId, "verified"],
    provenance: { sourceType: "experiment", sourceRef: runId + ":independent-check", recordedAt },
    evidenceRefs: [evidenceRef]
  };
}

/**
 * CPU-first, deterministic, local-only vertical-slice demonstration.
 * It persists a synthetic booking and confirmation event in the shared SQLite store,
 * verifies both records independently, then records evidence-backed verification.
 */
export async function runBookingWorkflowDemo({
  databasePath = ".brain-os-demo/booking-workflow.sqlite",
  reportPath,
  bookingId = "BOOKING-DEMO-001",
  approvalProvider,
  verifyReviewerAttestation,
  approvalLedgerPath
} = {}) {
  if (typeof databasePath !== "string" || !databasePath.trim()) throw new TypeError("databasePath is required");
  if (typeof bookingId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(bookingId)) {
    throw new TypeError("bookingId must be 1-64 safe identifier characters");
  }
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const memoryStart = memorySnapshot();
  const database = resolve(databasePath);
  const report = resolve(reportPath ?? database + ".report.json");
  const verificationReport = report + ".verification.json";
  const runId = "booking-demo:" + bookingId;
  const recordedAt = "2026-12-09T12:00:00.000Z";
  const task = taskFor(bookingId);
  const bookingRecordId = "booking:" + bookingId;
  const confirmationRecordId = "booking-confirmation:" + bookingId;
  const store = await new SqliteKnowledgeStore({ filePath: database }).open();

  try {
    await ensureKnowledge(store, {
      id: "booking-policy:persist-before-confirm",
      content: "A booking record must be persisted before its confirmation event is emitted.",
      kind: "rule", status: "validated", confidence: 1,
      tags: ["booking", "persistence", "confirmation"],
      provenance: { sourceType: "external_reference", sourceRef: "brain-os-v0.1-6-demo-contract", recordedAt },
      evidenceRefs: ["brain-os/demo/V0.1-6-INTEGRATED-DEMO.md"]
    });

    const retrieveKnowledge = createSqliteKnowledgeRetriever({ store });
    const cognitive = await runCognitiveCycle({ task, retrieveKnowledge });

    const registry = createActionRegistry([
      {
        actionId: "booking.persist",
        risk: "low",
        validateInput: input => input.bookingId === bookingId,
        execute: async ({ input }) => {
          await ensureKnowledge(store, observedRecord({
            id: bookingRecordId,
            content: "Booking record " + input.bookingId + " is persisted in SQLite.",
            kind: "entity", bookingId, runId, recordedAt
          }));
          return { bookingId: input.bookingId, persisted: Boolean(store.get(bookingRecordId)) };
        }
      },
      {
        actionId: "booking.emit_confirmation",
        risk: "low",
        validateInput: input => input.bookingId === bookingId,
        execute: async ({ input }) => {
          if (!store.get(bookingRecordId)) throw new Error("booking must be persisted before confirmation");
          await ensureKnowledge(store, observedRecord({
            id: confirmationRecordId,
            content: "Confirmation event emitted after booking " + input.bookingId + " was persisted.",
            kind: "event", bookingId, runId, recordedAt
          }));
          return { bookingId: input.bookingId, emitted: Boolean(store.get(confirmationRecordId)) };
        }
      }
    ]);

    const planned = buildDeterministicPlan({
      task,
      cognitive,
      registry,
      capabilities: [
        {
          actionId: "booking.persist",
          risk: "low",
          satisfiesCriteria: [task.successCriteria[0]],
          requiresValidatedKnowledge: ["booking-policy:persist-before-confirm"],
          buildInput: ({ task: currentTask }) => ({
            bookingId: currentTask.constraints.find(item => item.startsWith("bookingId=")).slice("bookingId=".length)
          })
        },
        {
          actionId: "booking.emit_confirmation",
          risk: "low",
          satisfiesCriteria: [task.successCriteria[1]],
          dependsOn: ["booking.persist"],
          requiresValidatedKnowledge: ["booking-policy:persist-before-confirm"],
          buildInput: ({ task: currentTask }) => ({
            bookingId: currentTask.constraints.find(item => item.startsWith("bookingId=")).slice("bookingId=".length)
          })
        }
      ]
    });
    const executionPlan = planned.plan;
    const authorized = await executeBookingPlanWithApproval({
      task,
      plan: executionPlan,
      registry,
      approvalProvider,
      verifyReviewerAttestation,
      ledgerPath: approvalLedgerPath ?? database + ".approvals.sqlite",
      executionId: "booking-execution:" + bookingId + ":" + startedAt
    });
    const execution = authorized.execution.execution;

    const booking = store.get(bookingRecordId);
    const confirmation = store.get(confirmationRecordId);
    const verification = {
      schemaVersion: 1,
      runId,
      bookingId,
      checks: {
        bookingPersisted: Boolean(booking && booking.metadata.status === "observed" && booking.content.includes("persisted in SQLite")),
        confirmationEmitted: Boolean(confirmation && confirmation.metadata.status === "observed" && confirmation.content.includes("emitted after booking"))
      },
      checkedAt: new Date().toISOString()
    };
    if (!verification.checks.bookingPersisted || !verification.checks.confirmationEmitted ||
        execution.stopReason !== "completed" || execution.results.some(result => result.status !== "completed")) {
      throw new Error("booking workflow verification failed; task will not be marked complete");
    }

    await mkdir(dirname(verificationReport), { recursive: true });
    await writeFile(verificationReport, JSON.stringify(verification, null, 2) + "\n", "utf8");

    await ensureKnowledge(store, verifiedRecord({
      id: "booking-verified:" + bookingId,
      content: "Booking record " + bookingId + " is independently verified as persisted in SQLite.",
      kind: "observation", bookingId, runId, recordedAt, evidenceRef: verificationReport
    }));
    await ensureKnowledge(store, verifiedRecord({
      id: "confirmation-verified:" + bookingId,
      content: "Confirmation event for booking " + bookingId + " is independently verified as emitted after persistence.",
      kind: "event", bookingId, runId, recordedAt, evidenceRef: verificationReport
    }));

    const evaluation = await evaluateTaskAndPlanRecovery({
      task,
      plan: executionPlan,
      retrieveKnowledge,
      execution,
      assessCriterion: async ({ criterion, availableEvidence }) => {
        const expectedId = criterion.startsWith("Booking record") ?
          "booking-verified:" + bookingId : "confirmation-verified:" + bookingId;
        const proof = availableEvidence.find(record => record.id === expectedId);
        return proof ?
          { status: "satisfied", evidenceRecordIds: [proof.id], reason: "Matched deterministic SQLite verification evidence." } :
          { status: "unknown", evidenceRecordIds: [], reason: "No validated verification record was found." };
      }
    });

    const memoryEnd = memorySnapshot();
    const uncertainty = {
      validatedEvidenceCount: cognitive.attention.validatedEvidenceCount,
      provisionalKnowledgeCount: cognitive.attention.provisionalKnowledgeCount,
      excludedKnowledgeCount: cognitive.attention.excludedKnowledgeCount,
      criteriaAssessed: evaluation.summary.totalCriteria,
      unknownCriteria: evaluation.summary.unknown,
      notSatisfiedCriteria: evaluation.summary.notSatisfied,
      unresolvedCriteria: evaluation.summary.unknown + evaluation.summary.notSatisfied,
      interpretation: "Counts describe retrieved knowledge and criterion outcomes; they are not a calibrated probability of correctness."
    };
    const result = {
      schemaVersion: 1,
      startedAt,
      elapsedMs: Number((performance.now() - started).toFixed(3)),
      resourceUsage: {
        measurement: "process.memoryUsage snapshots; not peak or isolated per-task measurements",
        start: memoryStart,
        end: memoryEnd,
        deltaBytes: Object.fromEntries(Object.keys(memoryStart).map(key => [key, memoryEnd[key] - memoryStart[key]]))
      },
      planning: {
        ...planned.trace,
        note: "The planner maps each success criterion to an explicit registered capability and checks its validated knowledge prerequisites; no language model is used."
      },
      uncertainty,
      runId,
      bookingId,
      databasePath: database,
      verificationReportPath: verificationReport,
      task,
      cognitive,
      execution,
      durableExecution: authorized.execution,
      authorization: authorized.approval,
      verification,
      evaluation
    };
    await writeFile(report, JSON.stringify(result, null, 2) + "\n", "utf8");
    return result;
  } finally {
    await store.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  runBookingWorkflowDemo({
    databasePath: process.argv[2] ?? ".brain-os-demo/booking-workflow.sqlite",
    bookingId: process.argv[3] ?? "BOOKING-DEMO-001"
  }).then(result => {
    process.stdout.write(JSON.stringify({
      bookingId: result.bookingId,
      elapsedMs: result.elapsedMs,
      resourceUsage: result.resourceUsage,
      planning: result.planning,
      uncertainty: result.uncertainty,
      cognitiveStages: result.cognitive.stages,
      execution: result.execution.results,
      verification: result.verification.checks,
      evaluation: result.evaluation.completion
    }, null, 2) + "\n");
  }).catch(error => {
    process.stderr.write(error.stack + "\n");
    process.exitCode = 1;
  });
}
