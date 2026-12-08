import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBrainOsChatApplication } from "./chat-application.mjs";

const validated = async () => ({
  status: "validated",
  confidence: 0.94,
  evidenceRefs: ["independent:a08-regression-fixture"]
});

test("A0.8 full lifecycle isolates two principals across the same SQLite database and restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a08-scope-"));
  const filePath = join(directory, "shared.sqlite");
  const calls = { alice: 0, bob: 0 };
  const makeApp = (principalId, answer) => createBrainOsChatApplication({
    filePath,
    principalId,
    partitionId: principalId + "-private",
    provider: {
      generate: async () => {
        calls[principalId]++;
        return { provider: "qwen-local", model: "fixture", text: answer };
      }
    },
    validateCandidate: validated
  });

  try {
    const aliceFirst = await makeApp("alice", "Alice-only validated result").answer("What is my private result?");
    const bobFirst = await makeApp("bob", "Bob-only validated result").answer("What is my private result?");
    assert.equal(aliceFirst.result.epistemicStatus, "validated");
    assert.equal(bobFirst.result.epistemicStatus, "validated");
    assert.equal(aliceFirst.result.output.answer, "Alice-only validated result");
    assert.equal(bobFirst.result.output.answer, "Bob-only validated result");
    assert.deepEqual(calls, { alice: 1, bob: 1 });

    const aliceAfterRestart = await makeApp("alice", "unexpected").answer("What is my private result?");
    const bobAfterRestart = await makeApp("bob", "unexpected").answer("What is my private result?");
    assert.equal(aliceAfterRestart.result.source, "shared_memory");
    assert.equal(bobAfterRestart.result.source, "shared_memory");
    assert.equal(aliceAfterRestart.result.output.answer, "Alice-only validated result");
    assert.equal(bobAfterRestart.result.output.answer, "Bob-only validated result");
    assert.deepEqual(calls, { alice: 1, bob: 1 });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("A0.8 unvalidated provider hypotheses are never reused as direct answers", async () => {
  let calls = 0;
  const memoryRecords = [];
  const memory = {
    async retrieveFromBrainOs() {
      return { sufficient: false, relevantContext: null };
    },
    async retainInBrainOs(record) {
      memoryRecords.push(record);
      return { stored: true, knowledgeRef: record.id, store: "test-memory" };
    }
  };
  const app = createBrainOsChatApplication({
    memory,
    provider: {
      generate: async () => {
        calls++;
        return { provider: "qwen-local", model: "fixture", text: "Unverified candidate " + calls };
      }
    }
  });
  const first = await app.answer("A question without independent evidence");
  const second = await app.answer("A question without independent evidence");
  assert.equal(first.result.epistemicStatus, "hypothesis");
  assert.equal(second.result.epistemicStatus, "hypothesis");
  assert.equal(first.result.source, "provider");
  assert.equal(second.result.source, "provider");
  assert.equal(calls, 2);
  assert.equal(memoryRecords.length, 2);
  assert.ok(memoryRecords.every(record => record.status === "hypothesis" && record.evidenceRefs.length === 0));
});

test("A0.8 cancellation and oversized requests stop before memory or provider access", async () => {
  let memoryCalls = 0;
  let providerCalls = 0;
  const memory = {
    async retrieveFromBrainOs() {
      memoryCalls++;
      return { sufficient: false, relevantContext: null };
    },
    async retainInBrainOs() {
      throw new Error("retention should not run");
    }
  };
  const app = createBrainOsChatApplication({
    memory,
    provider: {
      generate: async () => {
        providerCalls++;
        return { provider: "qwen-local", model: "fixture", text: "should not run" };
      }
    }
  });

  const controller = new AbortController();
  controller.abort();
  const cancelled = await app.answer("cancel this", { signal: controller.signal });
  assert.equal(cancelled.result.status, "rejected");
  assert.equal(cancelled.result.output, null);
  assert.equal(memoryCalls, 0);
  assert.equal(providerCalls, 0);

  const oversized = await app.answer("x".repeat(16_385));
  assert.equal(oversized.result.status, "rejected");
  assert.equal(oversized.result.output, null);
  assert.equal(memoryCalls, 0);
  assert.equal(providerCalls, 0);
});

test("A0.8 provider failure produces a failed result without fabricated output", async () => {
  const app = createBrainOsChatApplication({
    memory: {
      async retrieveFromBrainOs() { return { sufficient: false, relevantContext: null }; },
      async retainInBrainOs() { throw new Error("retention must not run"); }
    },
    provider: { generate: async () => { throw new Error("provider unavailable"); } }
  });
  const execution = await app.answer("A question during provider outage");
  assert.equal(execution.result.status, "failed");
  assert.equal(execution.result.output, null);
  assert.equal(execution.result.source, "none");
  assert.ok(execution.result.limitations.some(item => item.includes("provider failed")));
});
