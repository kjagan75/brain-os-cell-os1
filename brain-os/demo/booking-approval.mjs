import { createExecutionApprovalBinding, reviewPlanExecution } from "../runtime/execution-authorization.mjs";
import {
  SqliteExecutionApprovalLedger,
  executeDurablyApprovedPlan
} from "../runtime/sqlite-execution-approval-ledger.mjs";

/**
 * Human-review handoff for the synthetic booking vertical slice.
 * Authentication is supplied by the host; this module deliberately has no
 * built-in reviewer identity, local bypass, or implicit approval.
 */
export async function executeBookingPlanWithApproval({
  task,
  plan,
  registry,
  approvalProvider,
  verifyReviewerAttestation,
  ledgerPath,
  executionId,
  now
} = {}) {
  if (typeof approvalProvider !== "function") {
    throw new TypeError("a host approvalProvider is required; booking execution fails closed without human review");
  }
  if (typeof verifyReviewerAttestation !== "function") {
    throw new TypeError("a host reviewer-attestation verifier is required");
  }
  if (typeof ledgerPath !== "string" || !ledgerPath.trim()) {
    throw new TypeError("a durable approval ledgerPath is required");
  }
  if (typeof executionId !== "string" || !executionId.trim()) {
    throw new TypeError("a unique executionId is required");
  }

  const binding = createExecutionApprovalBinding({ task, plan });
  const supplied = await approvalProvider({
    task: structuredClone(task),
    plan: structuredClone(plan),
    binding: structuredClone(binding)
  });
  if (!supplied || typeof supplied !== "object" || !supplied.review || !supplied.reviewerAttestation) {
    throw new Error("approvalProvider must return both a review decision and reviewerAttestation");
  }

  // Recheck the exact plan after the external review callback returns.
  const currentBinding = createExecutionApprovalBinding({ task, plan });
  if (currentBinding.taskDigest !== binding.taskDigest ||
      currentBinding.planDigest !== binding.planDigest ||
      currentBinding.taskId !== binding.taskId) {
    throw new Error("task or execution plan changed while human approval was being obtained");
  }

  const executionNow = now ?? new Date().toISOString();
  const approvalResult = reviewPlanExecution({
    task,
    plan,
    review: supplied.review
  });
  if (approvalResult.status !== "approved_for_execution" ||
      approvalResult.executionAuthorized !== true ||
      approvalResult.replanningAuthorized !== false) {
    throw new Error("booking execution was not explicitly approved for this exact plan: " + approvalResult.status);
  }

  const ledger = await new SqliteExecutionApprovalLedger({
    filePath: ledgerPath,
    verifyReviewerAttestation
  }).open();
  try {
    const durable = ledger.create({
      approvalRecord: approvalResult.approvalRecord,
      reviewerAttestation: supplied.reviewerAttestation,
      createdAt: executionNow
    });
    const execution = await executeDurablyApprovedPlan({
      ledger,
      approvalId: durable.approvalId,
      executionId,
      task,
      plan,
      registry,
      policy: { maxActions: plan.actions.length, timeoutMs: 2_000 },
      now: executionNow
    });
    return Object.freeze({
      execution,
      approval: Object.freeze({
        approvalId: durable.approvalId,
        reviewerIdentity: durable.reviewerIdentity,
        state: execution.durableApprovalState,
        replanningAuthorized: false
      })
    });
  } finally {
    ledger.close();
  }
}
