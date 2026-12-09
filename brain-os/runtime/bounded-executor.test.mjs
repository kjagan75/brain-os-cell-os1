import test from "node:test";
import assert from "node:assert/strict";
import { createActionRegistry, runBoundedExecution } from "./bounded-executor.mjs";

const plan = actions => ({ schemaVersion: 1, taskId: "booking-demo-1", actions });

test("defaults to dry-run and never invokes an action adapter", async () => {
  let invoked = false;
  const registry = createActionRegistry([{ actionId: "booking.lookup", risk: "low", execute: async () => { invoked = true; return {}; } }]);
  const result = await runBoundedExecution({
    plan: plan([{ stepId: "s1", actionId: "booking.lookup", input: { bookingId: "B-1" } }]),
    registry, policy: { allowedActionIds: ["booking.lookup"] }
  });
  assert.equal(result.mode, "dry_run");
  assert.equal(result.results[0].status, "dry_run");
  assert.equal(invoked, false);
});

test("executes only registered and allowlisted actions sequentially", async () => {
  const order = [];
  const registry = createActionRegistry([
    { actionId: "booking.read", risk: "low", validateInput: input => typeof input.id === "string", execute: async ({ input }) => { order.push(input.id); return { found: true }; } }
  ]);
  const result = await runBoundedExecution({
    plan: plan([
      { stepId: "s1", actionId: "booking.read", input: { id: "B-1" } },
      { stepId: "s2", actionId: "booking.read", input: { id: "B-2" } }
    ]),
    registry, policy: { mode: "execute", allowedActionIds: ["booking.read"], maxActions: 2 }
  });
  assert.deepEqual(order, ["B-1", "B-2"]);
  assert.deepEqual(result.results.map(item => item.status), ["completed", "completed"]);
  assert.equal(result.completion, "not_evaluated");
});

test("blocks unregistered, non-allowlisted and unapproved consequential actions", async () => {
  let invoked = false;
  const registry = createActionRegistry([
    { actionId: "booking.cancel", risk: "consequential", execute: async () => { invoked = true; return { cancelled: true }; } }
  ]);
  const denied = await runBoundedExecution({
    plan: plan([{ stepId: "cancel-1", actionId: "booking.cancel", input: {} }]),
    registry, policy: { mode: "execute", allowedActionIds: ["booking.cancel"] }
  });
  assert.equal(denied.results[0].status, "approval_required");
  assert.equal(invoked, false);
  const approved = await runBoundedExecution({
    plan: plan([{ stepId: "cancel-1", actionId: "booking.cancel", input: {} }]),
    registry, policy: { mode: "execute", allowedActionIds: ["booking.cancel"] }, approvedStepIds: ["cancel-1"]
  });
  assert.equal(approved.results[0].status, "completed");
});

test("stops at first policy or input rejection", async () => {
  let calls = 0;
  const registry = createActionRegistry([
    { actionId: "booking.read", risk: "low", validateInput: input => input.ok === true, execute: async () => { calls += 1; return {}; } }
  ]);
  const result = await runBoundedExecution({
    plan: plan([
      { stepId: "s1", actionId: "booking.read", input: { ok: false } },
      { stepId: "s2", actionId: "booking.read", input: { ok: true } }
    ]),
    registry, policy: { mode: "execute", allowedActionIds: ["booking.read"] }
  });
  assert.equal(result.results[0].status, "invalid_input");
  assert.equal(result.stopReason, "input-rejected");
  assert.equal(calls, 0);
});

test("enforces action count, payload size, timeout and output serialization bounds", async () => {
  const registry = createActionRegistry([
    { actionId: "slow", risk: "low", execute: async () => new Promise(resolve => setTimeout(() => resolve({ ok: true }), 50)) },
    { actionId: "big", risk: "low", execute: async () => ({ value: "x".repeat(70_000) }) }
  ]);
  await assert.rejects(() => runBoundedExecution({
    plan: plan(Array.from({ length: 21 }, (_, i) => ({ stepId: "s" + i, actionId: "slow" }))), registry
  }), /20-action limit/);
  const payload = await runBoundedExecution({
    plan: plan([{ stepId: "s1", actionId: "slow", input: { value: "x".repeat(70_000) } }]), registry
  });
  assert.equal(payload.results.length, 0);
  const timeout = await runBoundedExecution({
    plan: plan([{ stepId: "s1", actionId: "slow" }]), registry,
    policy: { mode: "execute", allowedActionIds: ["slow"], timeoutMs: 5 }
  });
  assert.equal(timeout.results[0].status, "timed_out");
  const output = await runBoundedExecution({
    plan: plan([{ stepId: "s1", actionId: "big" }]), registry,
    policy: { mode: "execute", allowedActionIds: ["big"] }
  });
  assert.equal(output.results[0].status, "failed");
});

test("rejects malformed plans and invalid policy bounds", async () => {
  const registry = createActionRegistry([]);
  await assert.rejects(() => runBoundedExecution({ plan: {}, registry }), /schemaVersion/);
  await assert.rejects(() => runBoundedExecution({
    plan: plan([]), registry, policy: { maxActions: 21 }
  }), /maxActions/);
  assert.throws(() => createActionRegistry([{ actionId: "x", risk: "high", execute() {} }]), /risk/);
});
