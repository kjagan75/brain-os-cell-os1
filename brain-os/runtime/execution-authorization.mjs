import { createHash } from "node:crypto";
import { validateGoalTask } from "./goal-task.mjs";
import { runBoundedExecution } from "./bounded-executor.mjs";

const MAX_ACTIONS = 20;
const MAX_TIMEOUT_MS = 30_000;
const MAX_APPROVAL_WINDOW_MS = 15 * 60 * 1000;

function canonical(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
  }
  throw new TypeError("execution approval binding accepts JSON-compatible values only");
}

function digest(value) {
  return createHash("sha256").update(canonical(value), "utf8").digest("hex");
}

function validateTaskPlan({ task, plan } = {}) {
  const normalizedTask = validateGoalTask(task);
  if (!plan || typeof plan !== "object" || Array.isArray(plan) ||
      plan.schemaVersion !== 1 || plan.taskId !== normalizedTask.id ||
      !Array.isArray(plan.actions) || plan.actions.length < 1 || plan.actions.length > MAX_ACTIONS) {
    throw new Error("execution approval requires a version 1 plan with 1 to 20 actions for the supplied task");
  }
  const stepIds = new Set();
  const actionIds = new Set();
  const positions = new Map();
  plan.actions.forEach((step, index) => {
    if (!step || typeof step !== "object" || Array.isArray(step) ||
        typeof step.stepId !== "string" || !step.stepId.trim() ||
        typeof step.actionId !== "string" || !step.actionId.trim()) {
      throw new Error("every planned step requires stepId and actionId");
    }
    if (stepIds.has(step.stepId)) throw new Error("execution plan contains duplicate stepId");
    stepIds.add(step.stepId);
    actionIds.add(step.actionId);
    positions.set(step.stepId, index);
    if (!Array.isArray(step.dependsOn ?? [])) throw new Error("planned dependencies must be arrays");
  });
  for (const step of plan.actions) {
    for (const dependency of step.dependsOn ?? []) {
      if (!positions.has(dependency) || positions.get(dependency) >= positions.get(step.stepId)) {
        throw new Error("execution plan dependencies must exist and precede dependent steps");
      }
    }
  }
  return {
    normalizedTask,
    stepIds: [...stepIds],
    actionIds: [...actionIds].sort()
  };
}

/** Bind approval to the exact task and exact revised plan. */
export function createExecutionApprovalBinding({ task, plan } = {}) {
  const { normalizedTask } = validateTaskPlan({ task, plan });
  return Object.freeze({
    taskId: normalizedTask.id,
    taskDigest: digest(normalizedTask),
    planDigest: digest(plan)
  });
}

/**
 * Record an explicit human decision for the entire exact plan.
 * The host must authenticate reviewerId and persist/consume approval records securely.
 */
export function reviewPlanExecution({
  task, plan, review, priorApprovals = []
} = {}) {
  const { stepIds, actionIds } = validateTaskPlan({ task, plan });
  const binding = createExecutionApprovalBinding({ task, plan });
  if (!review || typeof review !== "object" || Array.isArray(review) ||
      !["approve", "reject"].includes(review.decision) ||
      typeof review.reviewerId !== "string" || !review.reviewerId.trim() ||
      typeof review.reviewedAt !== "string" || !Number.isFinite(Date.parse(review.reviewedAt)) ||
      typeof review.expiresAt !== "string" || !Number.isFinite(Date.parse(review.expiresAt)) ||
      !review.binding || typeof review.binding !== "object" || Array.isArray(review.binding)) {
    throw new Error("execution review requires decision, reviewerId, reviewedAt, expiresAt and binding");
  }
  if (!Array.isArray(priorApprovals)) throw new TypeError("priorApprovals must be an array");
  const reviewedAt = Date.parse(review.reviewedAt);
  const expiresAt = Date.parse(review.expiresAt);
  if (expiresAt <= reviewedAt || expiresAt - reviewedAt > MAX_APPROVAL_WINDOW_MS) {
    throw new Error("execution approval expiry must be within 15 minutes after review");
  }
  const keys = ["taskId", "taskDigest", "planDigest"];
  if (keys.some(key => typeof review.binding[key] !== "string" || !review.binding[key])) {
    throw new Error("execution approval binding is incomplete");
  }
  const bindingMatches = keys.every(key => review.binding[key] === binding[key]);
  const scopeMatches = Array.isArray(review.approvedStepIds) &&
    Array.isArray(review.allowedActionIds) &&
    review.approvedStepIds.length === stepIds.length &&
    stepIds.every(id => review.approvedStepIds.includes(id)) &&
    review.allowedActionIds.length === actionIds.length &&
    actionIds.every(id => review.allowedActionIds.includes(id));
  const status = !bindingMatches || !scopeMatches ? "stale" :
    review.decision === "approve" ? "approved_for_execution" : "rejected";
  const approvalId = "execution-approval:" + digest({
    binding: review.binding, decision: review.decision,
    reviewerId: review.reviewerId.trim(), reviewerIssuer: typeof review.reviewerIssuer === "string" && review.reviewerIssuer.trim() ? review.reviewerIssuer.trim() : null, reviewedAt: new Date(reviewedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    approvedStepIds: review.approvedStepIds ?? [],
    allowedActionIds: review.allowedActionIds ?? []
  });
  if (priorApprovals.some(item => item && item.approvalId === approvalId)) {
    throw new Error("duplicate execution approval record");
  }
  const approvalRecord = Object.freeze({
    approvalId,
    taskId: binding.taskId,
    reviewerId: review.reviewerId.trim(),
    reviewerIssuer: typeof review.reviewerIssuer === "string" && review.reviewerIssuer.trim() ? review.reviewerIssuer.trim() : null,
    reviewedAt: new Date(reviewedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(),
    decision: review.decision,
    status,
    binding: Object.freeze({ ...review.binding }),
    approvedStepIds: Object.freeze([...(review.approvedStepIds ?? [])]),
    allowedActionIds: Object.freeze([...(review.allowedActionIds ?? [])])
  });
  return Object.freeze({
    status,
    executionAuthorized: status === "approved_for_execution",
    replanningAuthorized: false,
    approvalRecord
  });
}

/**
 * Execute only the exact, currently approved plan through registered capabilities.
 * This is a process-local capability boundary, not an OS/container sandbox.
 */
export async function executeApprovedPlan({
  task, plan, approvalResult, registry, policy = {}, now = new Date().toISOString()
} = {}) {
  const { stepIds, actionIds } = validateTaskPlan({ task, plan });
  const binding = createExecutionApprovalBinding({ task, plan });
  const record = approvalResult?.approvalRecord;
  if (approvalResult?.status !== "approved_for_execution" ||
      approvalResult?.executionAuthorized !== true ||
      approvalResult?.replanningAuthorized !== false ||
      record?.status !== "approved_for_execution" ||
      record?.decision !== "approve" ||
      record?.taskId !== binding.taskId ||
      record?.binding?.taskId !== binding.taskId ||
      record?.binding?.taskDigest !== binding.taskDigest ||
      record?.binding?.planDigest !== binding.planDigest ||
      !Array.isArray(record.approvedStepIds) ||
      !Array.isArray(record.allowedActionIds) ||
      stepIds.length !== record.approvedStepIds.length ||
      !stepIds.every(id => record.approvedStepIds.includes(id)) ||
      actionIds.length !== record.allowedActionIds.length ||
      !actionIds.every(id => record.allowedActionIds.includes(id))) {
    throw new Error("a current explicit execution approval bound to this exact task and plan is required");
  }
  const nowMs = Date.parse(now);
  const reviewedAt = Date.parse(record.reviewedAt);
  const expiresAt = Date.parse(record.expiresAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(reviewedAt) || !Number.isFinite(expiresAt) ||
      nowMs < reviewedAt || nowMs > expiresAt) {
    throw new Error("execution approval is not currently valid");
  }
  if (!(registry instanceof Map)) throw new TypeError("registered action capability map is required");
  for (const step of plan.actions) {
    const registered = registry.get(step.actionId);
    if (!registered) throw new Error("approved action is not registered: " + step.actionId);
    if (registered.risk !== step.risk) throw new Error("registered action risk differs from approved plan: " + step.actionId);
  }
  const maxActions = policy.maxActions ?? stepIds.length;
  const timeoutMs = policy.timeoutMs ?? 5_000;
  if (!Number.isInteger(maxActions) || maxActions < stepIds.length || maxActions > MAX_ACTIONS) {
    throw new Error("execution policy maxActions must cover the approved plan and be at most 20");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new Error("execution policy timeoutMs must be between 1 and 30000");
  }
  const execution = await runBoundedExecution({
    plan,
    registry,
    policy: {
      mode: "execute",
      allowedActionIds: actionIds,
      maxActions,
      timeoutMs
    },
    approvedStepIds: stepIds
  });
  return Object.freeze({
    status: execution.stopReason === "completed" ? "execution_completed" : "execution_stopped",
    approvalId: record.approvalId,
    taskId: binding.taskId,
    planDigest: binding.planDigest,
    executionAuthorized: true,
    replanningAuthorized: false,
    execution
  });
}
