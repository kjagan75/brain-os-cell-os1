import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";
import { createCognitiveOrchestrator } from "./cognitive-orchestrator.mjs";

const request = (overrides = {}) => ({
  schemaVersion: 1, requestId: "a02-req-1", applicationId: "chat",
  actor: { principalId: "user-1", partitionId: "private-user-1" },
  task: { type: "answer-question", input: { query: "What is 2 + 2?" } },
  policy: { allowExternalAcquisition: false, allowKnowledgeRetention: false, requireEvidenceForPromotion: true, allowedActions: [] },
  providerPolicy: { mode: "disabled", preferredProviders: [] },
  ...overrides
});
const memory = (retrieve = async () => ({ sufficient: false })) => ({
  calls: [], retained: [],
  async retrieveFromBrainOs(args) { this.calls.push(args); return retrieve(args); },
  async retainInBrainOs(candidate) { this.retained.push(candidate); return { stored: true, knowledgeRef: candidate.id, store: "E004.1P" }; }
});
const allowProvider = {
  policy: { allowExternalAcquisition: true, allowKnowledgeRetention: true, requireEvidenceForPromotion: true, allowedActions: [] },
  providerPolicy: { mode: "allowed", preferredProviders: ["qwen"] }
};

test("validated shared-memory answer is reused without provider or native execution", async () => {
  const store = memory(async () => ({ sufficient: true, answer: "Stored answer", knowledgeRef: "k-1", epistemicStatus: "validated", confidence: 0.98, evidenceRefs: ["ev-1"] }));
  let calls = 0;
  const runtime = createCognitiveOrchestrator({ memory: store, provider: { generate: async () => { calls++; } } });
  const { result, trace } = await runtime.execute(request());
  assert.equal(result.source, "shared_memory");
  assert.equal(result.output.answer, "Stored answer");
  assert.equal(calls, 0);
  assert.deepEqual(trace.knowledgeRefs, ["k-1"]);
});

test("native capability completes a task with provider disabled", async () => {
  const runtime = createCognitiveOrchestrator({
    memory: memory(),
    nativeCapabilities: { "answer-question": async ({ query }) => ({ output: { answer: query.includes("2 + 2") ? "4" : "unknown" }, epistemicStatus: "inferred", confidence: 1 }) },
    provider: { generate: async () => { throw new Error("must not call"); } }
  });
  const { result } = await runtime.execute(request());
  assert.equal(result.source, "native");
  assert.equal(result.output.answer, "4");
});

test("unsupported request with provider disabled returns uncertainty, not an invented answer", async () => {
  const { result } = await createCognitiveOrchestrator({ memory: memory() }).execute(request());
  assert.equal(result.status, "uncertain");
  assert.equal(result.output, null);
  assert.equal(result.source, "none");
});

test("provider acquisition requires both policies and unverified output remains a hypothesis", async () => {
  const store = memory();
  let providerInput;
  const runtime = createCognitiveOrchestrator({
    memory: store,
    provider: { generate: async input => { providerInput = input; return { provider: "qwen", model: "qwen-test", text: "candidate answer" }; } }
  });
  const { result } = await runtime.execute(request(allowProvider));
  assert.equal(result.source, "provider");
  assert.equal(result.epistemicStatus, "hypothesis");
  assert.deepEqual(result.evidenceRefs, []);
  assert.equal(store.retained[0].status, "hypothesis");
  assert.deepEqual(store.retained[0].scope, { applicationId: "chat", principalId: "user-1", partitionId: "private-user-1" });
  assert.equal(providerInput.untrustedContext, null);
});

test("validated provider candidate requires independent evidence references", async () => {
  const store = memory();
  const runtime = createCognitiveOrchestrator({
    memory: store,
    provider: { generate: async () => ({ provider: "qwen", model: "test", text: "candidate" }) },
    validateCandidate: async () => ({ status: "validated", confidence: 0.91, evidenceRefs: ["independent:source:1"] })
  });
  const { result } = await runtime.execute(request(allowProvider));
  assert.equal(result.epistemicStatus, "validated");
  assert.deepEqual(result.evidenceRefs, ["independent:source:1"]);
  assert.equal(store.retained[0].status, "validated");
});

test("provider policy allowlist is enforced", async () => {
  let calls = 0;
  const runtime = createCognitiveOrchestrator({
    memory: memory(),
    provider: { generate: async () => { calls++; return { provider: "other", model: "test", text: "answer" }; } }
  });
  const { result } = await runtime.execute(request(allowProvider));
  assert.equal(calls, 1);
  assert.equal(result.status, "rejected");
  assert.equal(result.output, null);
});

test("provider, malformed output and memory failures fail safely", async () => {
  const allowed = request(allowProvider);
  const failed = await createCognitiveOrchestrator({ memory: memory(), provider: { generate: async () => { throw new Error("offline"); } } }).execute(allowed);
  assert.equal(failed.result.status, "failed");
  assert.equal(failed.result.output, null);
  const malformed = await createCognitiveOrchestrator({ memory: memory(), provider: { generate: async () => ({ provider: "qwen", model: "test", text: " " }) } }).execute(allowed);
  assert.equal(malformed.result.status, "failed");
  const noDb = { retrieveFromBrainOs: async () => { throw new Error("database offline"); }, retainInBrainOs: async () => ({ stored: false }) };
  assert.equal((await createCognitiveOrchestrator({ memory: noDb }).execute(request())).result.status, "failed");
});

test("trace includes lifecycle events without raw user prompt", async () => {
  const { trace } = await createCognitiveOrchestrator({ memory: memory() }).execute(request());
  assert.ok(trace.events.some(event => event.stage === "shared-memory-retrieval"));
  assert.equal(JSON.stringify(trace).includes("What is 2 + 2?"), false);
});

test("chat, Thirukkural and coding share one runtime and scoped memory interface", async () => {
  const store = memory();
  const runtime = createCognitiveOrchestrator({ memory: store });
  for (const applicationId of ["chat", "thirukkural", "coding"]) await runtime.execute(request({ applicationId }));
  assert.deepEqual(store.calls.map(call => call.scope.applicationId), ["chat", "thirukkural", "coding"]);
});


test("end-to-end orchestrator retains validated knowledge in real SQLite and reuses it after reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-orchestrator-"));
  const filePath = join(directory, "shared.sqlite");
  const memoryPort = createSqliteBrainOsKnowledgeAccess({
    openStore: () => new SqliteKnowledgeStore({ filePath }).open()
  });
  let providerCalls = 0;
  const runtime = createCognitiveOrchestrator({
    memory: memoryPort,
    provider: { generate: async () => {
      providerCalls += 1;
      return { provider: "qwen", model: "fixture-model", requestId: "provider-request-1", text: "BRAIN-OS coordinates shared cognitive capabilities." };
    } },
    validateCandidate: async () => ({ status: "validated", confidence: 0.94, evidenceRefs: ["independent:architecture-fixture"] })
  });
  const allowedRequest = request({
    policy: { allowExternalAcquisition: true, allowKnowledgeRetention: true, requireEvidenceForPromotion: true, allowedActions: [] },
    providerPolicy: { mode: "allowed", preferredProviders: ["qwen"] }
  });
  try {
    const first = await runtime.execute(allowedRequest);
    assert.equal(first.result.epistemicStatus, "validated");
    assert.equal(first.result.source, "provider");
    assert.equal(first.result.output.answer, "BRAIN-OS coordinates shared cognitive capabilities.");
    assert.equal(providerCalls, 1);

    const second = await runtime.execute({ ...allowedRequest, requestId: "a02-req-2" });
    assert.equal(second.result.source, "shared_memory");
    assert.equal(second.result.output.answer, first.result.output.answer);
    assert.equal(second.result.epistemicStatus, "validated");
    assert.equal(providerCalls, 1);
    assert.ok(second.trace.knowledgeRefs.length === 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("trusted identity resolver overrides caller-supplied principal and partition", async () => {
  const store = memory();
  const runtime = createCognitiveOrchestrator({
    memory: store,
    requireTrustedIdentity: true,
    resolveTrustedIdentity: async ({ requestedApplicationId, assertedPrincipalId }) => {
      assert.equal(requestedApplicationId, "chat");
      assert.equal(assertedPrincipalId, "attacker-controlled-user");
      return { applicationId: "chat", principalId: "authenticated-user-7", partitionId: "server-bound-private-7" };
    }
  });
  await runtime.execute(request({
    actor: { principalId: "attacker-controlled-user", partitionId: "attacker-partition" }
  }));
  assert.deepEqual(store.calls[0].scope, {
    applicationId: "chat",
    principalId: "authenticated-user-7",
    partitionId: "server-bound-private-7"
  });
});

test("production mode refuses to start without a trusted identity resolver", () => {
  assert.throws(() => createCognitiveOrchestrator({
    memory: memory(),
    requireTrustedIdentity: true
  }), /resolveTrustedIdentity is required/);
});

test("trusted identity failure denies execution before memory access", async () => {
  const store = memory();
  const runtime = createCognitiveOrchestrator({
    memory: store,
    requireTrustedIdentity: true,
    resolveTrustedIdentity: async () => { throw new Error("identity service offline"); }
  });
  await assert.rejects(() => runtime.execute(request()), /Trusted identity resolution failed/);
  assert.equal(store.calls.length, 0);
});

test("trusted identity cannot switch the requested application to another application", async () => {
  const store = memory();
  const runtime = createCognitiveOrchestrator({
    memory: store,
    requireTrustedIdentity: true,
    resolveTrustedIdentity: async () => ({
      applicationId: "another-application", principalId: "user-1", partitionId: "private-1"
    })
  });
  await assert.rejects(() => runtime.execute(request()), /Application identity is not authorised/);
  assert.equal(store.calls.length, 0);
});

test("oversized user query is rejected before memory and provider access", async () => {
  const store = memory();
  let providerCalls = 0;
  const runtime = createCognitiveOrchestrator({
    memory: store,
    maxQueryChars: 8,
    provider: { generate: async () => { providerCalls += 1; return { provider: "qwen", model: "test", text: "answer" }; } }
  });
  const { result } = await runtime.execute(request({
    task: { type: "answer-question", input: { query: "this query is deliberately too long" } }
  }));
  assert.equal(result.status, "rejected");
  assert.equal(store.calls.length, 0);
  assert.equal(providerCalls, 0);
});

test("oversized retrieved context is not forwarded to the external provider", async () => {
  let providerInput;
  const store = memory(async () => ({
    sufficient: false,
    relevantContext: "X".repeat(100)
  }));
  const runtime = createCognitiveOrchestrator({
    memory: store,
    maxContextChars: 10,
    provider: { generate: async input => {
      providerInput = input;
      return { provider: "qwen", model: "test", text: "candidate" };
    } }
  });
  await runtime.execute(request(allowProvider));
  assert.equal(providerInput.untrustedContext, null);
});

test("oversized provider candidate is rejected and never retained", async () => {
  const store = memory();
  const runtime = createCognitiveOrchestrator({
    memory: store,
    maxCandidateChars: 5,
    provider: { generate: async () => ({ provider: "qwen", model: "test", text: "too long candidate" }) }
  });
  const { result } = await runtime.execute(request(allowProvider));
  assert.equal(result.status, "failed");
  assert.equal(store.retained.length, 0);
});
