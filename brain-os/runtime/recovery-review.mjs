import { createHash } from "node:crypto";
import { validateGoalTask } from "./goal-task.mjs";

const MAX_ACTIONS = 20;
const PROPOSAL_TYPES = new Set(["repair_execution", "collect_evidence", "revise_plan"]);
const DECISIONS = new Set(["approve", "reject", "request_revision"]);

function canonical(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
  }
  throw new TypeError("review binding accepts JSON-compatible values only");
}

function digest(value) {
  return createHash("sha256").update(canonical(value), "utf8").digest("hex");
}

function validateInputs({ task, plan, proposal } = {}) {
  const normalizedTask = validateGoalTask(task);
  if (!plan || typeof plan !== "object" || Array.isArray(plan) ||
      plan.schemaVersion !== 1 || plan.taskId !== normalizedTask.id ||
      !Array.isArray(plan.actions) || plan.actions.length === 0 || plan.actions.length > MAX_ACTIONS) {
    throw new Error("review requires a version 1 plan for the supplied task");
  }
  if (!proposal || typeof proposal !== "object" || Array.isArray(proposal) ||
      typeof proposal.proposalId !== "string" || !proposal.proposalId.trim() ||
      !PROPOSAL_TYPES.has(proposal.type) || proposal.status !== "proposed" ||
      proposal.requiresHumanApproval !== true || proposal.autoExecutable !== false ||
      !Array.isArray(proposal.affectedCriterionIds) || !Array.isArray(proposal.relatedActionIds)) {
    throw new Error("review requires a valid, pending, human-gated recovery proposal");
  }
  return { normalizedTask, plan, proposal };
}

/** Create a SHA-256 binding for the exact task, proposal and plan revision. */
export function createRecoveryReviewBinding(input) {
  const { normalizedTask, plan, proposal } = validateInputs(input);
  return Object.freeze({
    taskId: normalizedTask.id,
    proposalId: proposal.proposalId,
    planTaskId: plan.taskId,
    taskDigest: digest(normalizedTask),
    planDigest: digest(plan),
    proposalDigest: digest(proposal)
  });
}

/**
 * Apply a human review decision to one exact recovery proposal.
 * Approval authorizes a separate replanning operation only; it never authorizes execution.
 * The caller is responsible for authenticating reviewerId and persisting the returned record.
 */
export function reviewRecoveryProposal({
  task, plan, proposal, review, priorReviews = []
} = {}) {
  const binding = createRecoveryReviewBinding({ task, plan, proposal });
  if (!review || typeof review !== "object" || Array.isArray(review) ||
      !DECISIONS.has(review.decision) ||
      typeof review.reviewerId !== "string" || !review.reviewerId.trim() ||
      typeof review.reviewedAt !== "string" || !Number.isFinite(Date.parse(review.reviewedAt)) ||
      !review.binding || typeof review.binding !== "object" || Array.isArray(review.binding)) {
    throw new Error("review requires a valid decision, reviewerId, reviewedAt and binding");
  }
  if (!Array.isArray(priorReviews)) throw new TypeError("priorReviews must be an array");

  const supplied = review.binding;
  const bindingKeys = ["taskId", "proposalId", "planTaskId", "taskDigest", "planDigest", "proposalDigest"];
  if (bindingKeys.some(key => typeof supplied[key] !== "string" || !supplied[key])) {
    throw new Error("review binding is incomplete");
  }
  const bindingMatches = bindingKeys.every(key => supplied[key] === binding[key]);
  const status = !bindingMatches ? "stale" :
    review.decision === "approve" ? "approved_for_replanning" :
    review.decision === "reject" ? "rejected" : "needs_revision";
  const reviewId = "recovery-review:" + digest({
    binding: supplied,
    decision: review.decision,
    reviewerId: review.reviewerId.trim(),
    reviewedAt: review.reviewedAt
  });
  if (priorReviews.some(item => item && item.reviewId === reviewId)) {
    throw new Error("duplicate recovery review record");
  }

  const reviewRecord = Object.freeze({
    reviewId,
    taskId: binding.taskId,
    proposalId: binding.proposalId,
    reviewerId: review.reviewerId.trim(),
    reviewedAt: review.reviewedAt,
    decision: review.decision,
    status,
    binding: Object.freeze({ ...supplied })
  });
  return Object.freeze({
    status,
    replanningAuthorized: status === "approved_for_replanning",
    executionAuthorized: false,
    reviewRecord
  });
}
