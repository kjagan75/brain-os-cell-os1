import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { createBrainOsChatApplication } from "./chat-application.mjs";

const memoryStub = () => ({
  retrieved: [],
  retained: [],
  async retrieveFromBrainOs(input) {
    this.retrieved.push(input);
    return { sufficient: false, relevantContext: null };
  },
  async retainInBrainOs(candidate) {
    this.retained.push(candidate);
    return { stored: true, knowledgeRef: candidate.id, store: "test-memory" };
  }
});

test("chat uses the shared runtime and provider-disabled mode returns uncertainty", async () => {
  const memory = memoryStub();
  const app = createBrainOsChatApplication({ memory });
  const execution = await app.answer("What is BRAIN-OS?");
  assert.equal(execution.result.status, "uncertain");
  assert.equal(execution.result.source, "none");
  assert.deepEqual(memory.retrieved[0].scope, {
    applicationId: "chat",
    principalId: "local-development-user",
    partitionId: "local-development-private"
  });
  assert.equal(execution.trace.events.some(event => event.stage === "shared-memory-retrieval"), true);
});

test("Qwen candidate flows through the shared orchestrator and stays a hypothesis without evidence", async () => {
  const memory = memoryStub();
  let providerCalls = 0;
  const app = createBrainOsChatApplication({
    memory,
    provider: { generate: async () => {
      providerCalls++;
      return { provider: "qwen-local", model: "qwen3:4b", text: "A candidate answer." };
    } }
  });
  const execution = await app.answer("A factual question");
  assert.equal(providerCalls, 1);
  assert.equal(execution.result.source, "provider");
  assert.equal(execution.result.output.answer, "A candidate answer.");
  assert.equal(execution.result.epistemicStatus, "hypothesis");
  assert.deepEqual(execution.result.evidenceRefs, []);
  assert.equal(memory.retained[0].status, "hypothesis");
});

test("feedback is retained as a user observation and never promoted automatically", async () => {
  const memory = memoryStub();
  const app = createBrainOsChatApplication({ memory });
  const execution = await app.answer("Question for feedback");
  const saved = await app.recordFeedback({
    request: execution.request,
    result: execution.result,
    rating: "incorrect",
    comment: "The response missed an important condition."
  });
  const observation = memory.retained[0];
  assert.equal(saved.stored, true);
  assert.equal(observation.kind, "observation");
  assert.equal(observation.status, "hypothesis");
  assert.equal(observation.confidence, 0.5);
  assert.deepEqual(observation.evidenceRefs, []);
  assert.equal(observation.provenance.sourceType, "user_input");
  assert.equal(observation.taskContext.taskType, "chat-feedback");
  assert.equal(observation.scope.applicationId, "chat");
});

test("feedback rejects mismatched requests and unsupported ratings", async () => {
  const app = createBrainOsChatApplication({ memory: memoryStub() });
  const execution = await app.answer("Question");
  await assert.rejects(() => app.recordFeedback({
    request: { ...execution.request, requestId: "different" },
    result: execution.result,
    rating: "useful"
  }), /does not match/);
  await assert.rejects(() => app.recordFeedback({
    request: execution.request,
    result: execution.result,
    rating: "trust-me"
  }), /rating must be/);
});

test("production-style construction requires a trusted identity resolver", () => {
  assert.throws(() => createBrainOsChatApplication({
    memory: memoryStub(),
    requireTrustedIdentity: true
  }), /resolveTrustedIdentity is required/);
});

test("host identity resolver determines the scope used by shared memory", async () => {
  const memory = memoryStub();
  let resolverInput;
  const app = createBrainOsChatApplication({
    memory,
    resolveTrustedIdentity: async input => {
      resolverInput = input;
      return { applicationId: "chat", principalId: "authenticated-user", partitionId: "authenticated-private" };
    }
  });
  const execution = await app.answer("Scoped question");
  assert.deepEqual(memory.retrieved[0].scope, {
    applicationId: "chat",
    principalId: "authenticated-user",
    partitionId: "authenticated-private"
  });
  await app.recordFeedback({ request: execution.request, result: execution.result, rating: "useful" });
  assert.deepEqual(memory.retained[0].scope, {
    applicationId: "chat",
    principalId: "authenticated-user",
    partitionId: "authenticated-private"
  });
  assert.equal("principalId" in resolverInput, false);
  assert.equal("partitionId" in resolverInput, false);
});

test("real E004.1P SQLite persists validated chat knowledge and reuses it after reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-a07-"));
  const filePath = join(directory, "chat.sqlite");
  let providerCalls = 0;
  const provider = { generate: async () => {
    providerCalls++;
    return { provider: "qwen-local", model: "qwen3:4b", text: "Evidence-backed answer." };
  } };
  const validateCandidate = async () => ({
    status: "validated",
    confidence: 0.93,
    evidenceRefs: ["independent:test-source"]
  });
  try {
    const firstApp = createBrainOsChatApplication({
      filePath, provider, validateCandidate,
      principalId: "test-user", partitionId: "test-private"
    });
    const first = await firstApp.answer("A repeatable question");
    assert.equal(first.result.epistemicStatus, "validated");
    assert.equal(first.result.source, "provider");
    assert.equal(providerCalls, 1);

    const secondApp = createBrainOsChatApplication({
      filePath, provider, validateCandidate,
      principalId: "test-user", partitionId: "test-private"
    });
    const second = await secondApp.answer("A repeatable question");
    assert.equal(second.result.source, "shared_memory");
    assert.equal(second.result.output.answer, "Evidence-backed answer.");
    assert.equal(second.result.epistemicStatus, "validated");
    assert.equal(providerCalls, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
