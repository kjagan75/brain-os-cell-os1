import test from "node:test";
import assert from "node:assert/strict";
import { createGoalTask, validateGoalTask } from "./goal-task.mjs";

const fixedTime = "2026-12-09T12:00:00.000Z";

test("creates a versioned task that needs definition when success criteria are absent", () => {
  const task = createGoalTask({ id: "task-1", goal: "Inspect the booking workflow", createdAt: fixedTime });
  assert.equal(task.schemaVersion, 1);
  assert.equal(task.id, "task-1");
  assert.equal(task.status, "needs_definition");
  assert.deepEqual(task.successCriteria, []);
  assert.equal(task.provenance.sourceType, "user_input");
  assert.equal(task.provenance.sourceRef, "goal-task:task-1");
});

test("marks a task ready only when explicit success criteria are supplied", () => {
  const task = createGoalTask({
    id: "task-2", goal: "Inspect the booking workflow",
    constraints: ["Use the supplied sample repository only"],
    successCriteria: ["Identify the booking entry point", "Cite the source files"], createdAt: fixedTime
  });
  assert.equal(task.status, "ready");
  assert.equal(task.successCriteria.length, 2);
});

test("rejects empty or oversized goals", () => {
  assert.throws(() => createGoalTask({ goal: "  " }), /goal must be a non-empty string/);
  assert.throws(() => createGoalTask({ goal: "x".repeat(2001) }), /at most 2000 characters/);
});

test("rejects malformed or duplicate constraints and success criteria", () => {
  assert.throws(() => createGoalTask({ goal: "A goal", constraints: "not-an-array" }), /constraints must be an array/);
  assert.throws(() => createGoalTask({ goal: "A goal", constraints: ["same", "same"] }), /must not contain duplicates/);
  assert.throws(() => createGoalTask({ goal: "A goal", successCriteria: [""] }), /must be a non-empty string/);
});

test("rejects invalid timestamps and schema versions", () => {
  assert.throws(() => createGoalTask({ goal: "A goal", createdAt: "yesterday" }), /valid ISO-8601/);
  assert.throws(() => validateGoalTask({ schemaVersion: 2 }), /unsupported goal task schemaVersion/);
});

test("validates provenance and returns a defensive normalized copy", () => {
  const task = createGoalTask({ id: "task-3", goal: "Review evidence", successCriteria: ["Evidence is cited"], createdAt: fixedTime });
  const restored = validateGoalTask(task);
  assert.deepEqual(restored, task);
  assert.notEqual(restored, task);
  assert.throws(() => validateGoalTask({ ...task, provenance: { ...task.provenance, sourceRef: "forged" } }), /provenance is invalid/);
  assert.throws(() => validateGoalTask({ ...task, status: "completed" }), /status does not match/);
});
