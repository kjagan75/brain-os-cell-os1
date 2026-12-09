const MAX_ACTIONS = 20;
const MAX_PAYLOAD_BYTES = 64 * 1024;
const MAX_TIMEOUT_MS = 30_000;

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function jsonCloneWithinLimit(value, label) {
  let json;
  try { json = JSON.stringify(value); }
  catch { throw new TypeError(label + " must be JSON serializable"); }
  if (json === undefined) throw new TypeError(label + " must be JSON serializable");
  if (Buffer.byteLength(json, "utf8") > MAX_PAYLOAD_BYTES) {
    throw new RangeError(label + " exceeds the 64 KiB limit");
  }
  return JSON.parse(json);
}

export function createActionRegistry(actions = []) {
  if (!Array.isArray(actions)) throw new TypeError("actions must be an array");
  const registry = new Map();
  for (const action of actions) {
    if (!action || !nonEmpty(action.actionId)) throw new TypeError("registered actionId is required");
    if (registry.has(action.actionId)) throw new Error("duplicate registered action: " + action.actionId);
    if (!["low", "consequential"].includes(action.risk)) throw new Error("action risk must be low or consequential");
    if (typeof action.execute !== "function") throw new TypeError("action execute adapter is required");
    if (action.validateInput !== undefined && typeof action.validateInput !== "function") {
      throw new TypeError("validateInput must be a function");
    }
    registry.set(action.actionId, Object.freeze({ ...action }));
  }
  return registry;
}

/**
 * Execute a short, sequential plan using explicitly registered capabilities only.
 * Dry-run is the default. This is a process-local capability boundary, not an OS/container sandbox.
 * Adapters must honour AbortSignal; the runner cannot forcibly terminate arbitrary JavaScript.
 */
export async function runBoundedExecution({
  plan, registry, policy = {}, approvedStepIds = []
} = {}) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) throw new TypeError("execution plan is required");
  if (plan.schemaVersion !== 1) throw new Error("unsupported execution plan schemaVersion");
  if (!nonEmpty(plan.taskId)) throw new Error("plan.taskId is required");
  if (!Array.isArray(plan.actions)) throw new TypeError("plan.actions must be an array");
  if (plan.actions.length > MAX_ACTIONS) throw new RangeError("plan exceeds the 20-action limit");
  if (!(registry instanceof Map)) throw new TypeError("an action registry is required");
  const mode = policy.mode ?? "dry_run";
  if (!["dry_run", "execute"].includes(mode)) throw new Error("policy.mode must be dry_run or execute");
  const allowed = policy.allowedActionIds ?? [];
  if (!Array.isArray(allowed) || allowed.some(id => !nonEmpty(id)) || new Set(allowed).size !== allowed.length) {
    throw new TypeError("policy.allowedActionIds must be a unique string array");
  }
  if (!Array.isArray(approvedStepIds) || approvedStepIds.some(id => !nonEmpty(id))) {
    throw new TypeError("approvedStepIds must be a string array");
  }
  const maxActions = policy.maxActions ?? MAX_ACTIONS;
  const timeoutMs = policy.timeoutMs ?? 5_000;
  if (!Number.isInteger(maxActions) || maxActions < 1 || maxActions > MAX_ACTIONS) {
    throw new RangeError("policy.maxActions must be between 1 and 20");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new RangeError("policy.timeoutMs must be between 1 and 30000");
  }
  if (plan.actions.length > maxActions) throw new RangeError("plan exceeds policy.maxActions");

  const seenStepIds = new Set();
  const results = [];
  let stopReason = "completed";
  for (const step of plan.actions) {
    if (!step || typeof step !== "object" || Array.isArray(step) ||
        !nonEmpty(step.stepId) || !nonEmpty(step.actionId)) {
      throw new TypeError("each step requires stepId and actionId");
    }
    if (seenStepIds.has(step.stepId)) throw new Error("duplicate execution stepId: " + step.stepId);
    seenStepIds.add(step.stepId);
    const input = jsonCloneWithinLimit(step.input ?? {}, "action input");

    if (mode === "dry_run") {
      results.push({ stepId: step.stepId, actionId: step.actionId, status: "dry_run" });
      continue;
    }
    if (!allowed.includes(step.actionId)) {
      results.push({ stepId: step.stepId, actionId: step.actionId, status: "blocked", reason: "action is not allowlisted by policy" });
      stopReason = "policy-blocked";
      break;
    }
    const action = registry.get(step.actionId);
    if (!action) {
      results.push({ stepId: step.stepId, actionId: step.actionId, status: "blocked", reason: "action is not registered" });
      stopReason = "unregistered-action";
      break;
    }
    if (action.risk === "consequential" && !approvedStepIds.includes(step.stepId)) {
      results.push({ stepId: step.stepId, actionId: step.actionId, status: "approval_required" });
      stopReason = "human-approval-required";
      break;
    }
    if (action.validateInput && action.validateInput(input) !== true) {
      results.push({ stepId: step.stepId, actionId: step.actionId, status: "invalid_input" });
      stopReason = "input-rejected";
      break;
    }

    const controller = new AbortController();
    let timeout;
    try {
      const execution = Promise.resolve().then(() => action.execute({
        input, taskId: plan.taskId, stepId: step.stepId, signal: controller.signal
      }));
      const timed = new Promise((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort(new Error("action timed out"));
          reject(new Error("action timed out"));
        }, timeoutMs);
      });
      const output = await Promise.race([execution, timed]);
      results.push({
        stepId: step.stepId, actionId: step.actionId, status: "completed",
        output: jsonCloneWithinLimit(output, "action output")
      });
    } catch (error) {
      const timedOut = error?.message === "action timed out";
      results.push({
        stepId: step.stepId, actionId: step.actionId,
        status: timedOut ? "timed_out" : "failed",
        reason: String(error?.message ?? "action failed").slice(0, 500)
      });
      stopReason = timedOut ? "timeout" : "action-failed";
      break;
    } finally {
      clearTimeout(timeout);
    }
  }

  return Object.freeze({
    schemaVersion: 1,
    taskId: plan.taskId,
    mode,
    results: Object.freeze(results),
    completedCount: results.filter(result => result.status === "completed").length,
    stopReason,
    completion: "not_evaluated"
  });
}
