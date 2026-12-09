import { randomUUID } from "node:crypto";

const MAX_GOAL_LENGTH = 2000;
const MAX_ITEMS = 20;
const MAX_ITEM_LENGTH = 500;
const TASK_STATUSES = new Set(["needs_definition", "ready"]);

function nonEmptyString(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " must be a non-empty string");
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new Error(label + " must be at most " + maxLength + " characters");
  return normalized;
}

function normalizeTextList(value, label) {
  if (!Array.isArray(value)) throw new Error(label + " must be an array");
  if (value.length > MAX_ITEMS) throw new Error(label + " must contain at most " + MAX_ITEMS + " items");
  const normalized = value.map((item, index) => nonEmptyString(item, label + "[" + index + "]", MAX_ITEM_LENGTH));
  if (new Set(normalized).size !== normalized.length) throw new Error(label + " must not contain duplicates");
  return normalized;
}

function normalizeTimestamp(value) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)) || !/^\\d{4}-\\d{2}-\\d{2}T/.test(value)) {
    throw new Error("createdAt must be a valid ISO-8601 timestamp");
  }
  return new Date(value).toISOString();
}

/** Create a versioned task envelope; this is not a natural-language planner. */
export function createGoalTask({
  id = randomUUID(), goal, constraints = [], successCriteria = [], createdAt = new Date().toISOString()
} = {}) {
  const taskId = nonEmptyString(id, "id", 128);
  const normalizedGoal = nonEmptyString(goal, "goal", MAX_GOAL_LENGTH);
  const normalizedConstraints = normalizeTextList(constraints, "constraints");
  const normalizedCriteria = normalizeTextList(successCriteria, "successCriteria");
  const timestamp = normalizeTimestamp(createdAt);
  return Object.freeze({
    schemaVersion: 1,
    id: taskId,
    goal: normalizedGoal,
    constraints: Object.freeze(normalizedConstraints),
    successCriteria: Object.freeze(normalizedCriteria),
    status: normalizedCriteria.length > 0 ? "ready" : "needs_definition",
    provenance: Object.freeze({ sourceType: "user_input", sourceRef: "goal-task:" + taskId, recordedAt: timestamp }),
    createdAt: timestamp
  });
}

/** Validate and defensively normalize a task envelope before runtime use. */
export function validateGoalTask(task) {
  if (!task || typeof task !== "object" || Array.isArray(task)) throw new Error("goal task must be an object");
  if (task.schemaVersion !== 1) throw new Error("unsupported goal task schemaVersion");
  const normalized = createGoalTask({
    id: task.id, goal: task.goal, constraints: task.constraints,
    successCriteria: task.successCriteria, createdAt: task.createdAt
  });
  if (!TASK_STATUSES.has(task.status) || task.status !== normalized.status) {
    throw new Error("goal task status does not match its definition");
  }
  if (!task.provenance || task.provenance.sourceType !== "user_input" ||
      task.provenance.sourceRef !== "goal-task:" + normalized.id ||
      normalizeTimestamp(task.provenance.recordedAt) !== normalized.createdAt) {
    throw new Error("goal task provenance is invalid");
  }
  return normalized;
}
