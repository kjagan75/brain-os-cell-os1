import { createGoalTask } from "./goal-task.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { runCognitiveCycle } from "./cognitive-cycle.mjs";

const task = createGoalTask({
  id: "booking-review-1", goal: "Understand the booking workflow",
  constraints: ["Use the supplied evidence only"],
  successCriteria: ["Identify booking entry point", "Trace confirmation path"],
  createdAt: "2026-12-09T12:00:00.000Z"
});
const provenance = { sourceType: "experiment", sourceRef: "fixture:test", recordedAt: "2026-12-09T12:00:00.000Z" };
const records = [
  { id: "h1", content: "A possible booking entry point", kind: "hypothesis", status: "hypothesis", confidence: 0.9, tags: [], provenance, evidenceRefs: [] },
  { id: "v1", content: "The booking route is registered in the router", kind: "observation", status: "validated", confidence: 0.8, tags: [], provenance, evidenceRefs: ["src/router.test.mjs"] },
  { id: "r1", content: "An outdated route claim", kind: "observation", status: "superseded", confidence: 1, tags: [], provenance, evidenceRefs: [] }
];

test("retrieves, ranks and separates validated evidence from provisional knowledge", async () => {
  let received;
  const result = await runCognitiveCycle({
    task, retrieveKnowledge: async query => { received = query; return records; }
  });
  assert.equal(received.taskId, task.id);
  assert.deepEqual(result.attention.selectedRecordIds, ["v1", "h1", "r1"]);
  assert.deepEqual(result.knowledge.validatedEvidence.map(item => item.id), ["v1"]);
  assert.deepEqual(result.knowledge.provisional.map(item => item.id), ["h1"]);
  assert.deepEqual(result.knowledge.excluded.map(item => item.id), ["r1"]);
  assert.equal(result.completion.status, "not_evaluated");
  assert.equal(result.openSuccessCriteria.length, 2);
});

test("does not claim completion or silently close success criteria", async () => {
  const result = await runCognitiveCycle({ task, retrieveKnowledge: async () => [records[1]] });
  assert.deepEqual(result.openSuccessCriteria, task.successCriteria);
  assert.ok(result.nextActions.every(action => action.status === "pending"));
  assert.equal(result.completion.status, "not_evaluated");
});

test("rejects a task without explicit success criteria", async () => {
  await assert.rejects(() => runCognitiveCycle({
    task: createGoalTask({ id: task.id, goal: task.goal, constraints: [...task.constraints], successCriteria: [], createdAt: task.createdAt }),
    retrieveKnowledge: async () => []
  }), /explicit success criteria/);
});

test("rejects invalid retrieval adapters and malformed knowledge evidence", async () => {
  await assert.rejects(() => runCognitiveCycle({ task }), /retrieveKnowledge adapter is required/);
  await assert.rejects(() => runCognitiveCycle({ task, retrieveKnowledge: async () => ({}) }), /must return an array/);
  await assert.rejects(() => runCognitiveCycle({
    task,
    retrieveKnowledge: async () => [{
      ...records[1], evidenceRefs: []
    }]
  }), /validated knowledge requires at least one evidence reference/);
});

test("bounds retrieval result count", async () => {
  await assert.rejects(() => runCognitiveCycle({
    task, maxResults: 0, retrieveKnowledge: async () => []
  }), /maxResults must be an integer/);
});
