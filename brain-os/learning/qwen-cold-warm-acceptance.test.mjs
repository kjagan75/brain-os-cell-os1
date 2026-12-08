import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { createQwenBrainOsRuntime } from "./qwen-brain-runtime.mjs";

function sequentialIds() {
  let next = 0;
  return () => `cold-warm-${++next}`;
}

function createRuntime(filePath, options) {
  return createQwenBrainOsRuntime({
    filePath,
    // Each retrieval and retention opens a fresh SQLite connection. This
    // exercises the persisted E004.1P store rather than an in-memory cache.
    openStore: async () => new SqliteKnowledgeStore({ filePath }).open(),
    createId: sequentialIds(),
    ...options
  });
}

test("cold Qwen hypothesis is retained in SQLite but never reused as validated knowledge", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-cold-hypothesis-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  let providerCalls = 0;
  const runtime = createRuntime(filePath, {
    provider: {
      generate: async () => {
        providerCalls += 1;
        return {
          provider: "qwen",
          model: "qwen-test",
          requestId: `request-${providerCalls}`,
          text: "An unverified candidate answer."
        };
      }
    }
  });

  const first = await runtime.answer({ query: "Define a new BRAIN-OS learning concept." });
  const second = await runtime.answer({ query: "Define a new BRAIN-OS learning concept." });

  assert.equal(first.source, "external_model");
  assert.equal(first.epistemicStatus, "hypothesis");
  assert.equal(first.retention.stored, true);
  assert.equal(second.source, "external_model");
  assert.equal(second.epistemicStatus, "hypothesis");
  assert.equal(providerCalls, 2);

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  try {
    assert.equal(store.count, 2);
    assert.ok(store.list().every(record => record.metadata.status === "hypothesis"));
  } finally {
    await store.close();
  }
});

test("cold evidence-validated knowledge survives SQLite reopen and is reused without another Qwen call", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-cold-validated-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  let providerCalls = 0;
  const runtime = createRuntime(filePath, {
    provider: {
      generate: async () => {
        providerCalls += 1;
        return {
          provider: "qwen",
          model: "qwen-test",
          requestId: "request-validated",
          text: "BRAIN-OS retrieves shared knowledge before requesting missing information."
        };
      }
    },
    evidenceValidation: {
      resolveEvidence: async () => [{
        sourceRef: "independent-reference:brain-os-learning",
        sourceType: "external_reference"
      }],
      verifyEvidence: async () => ({
        verified: true,
        supports: true,
        confidence: 0.94
      }),
      evaluateCandidate: async () => ({
        status: "pass",
        confidence: 0.92
      })
    }
  });

  const first = await runtime.answer({ query: "How does BRAIN-OS handle a knowledge miss?" });
  const second = await runtime.answer({ query: "How does BRAIN-OS handle a knowledge miss?" });

  assert.equal(first.source, "external_model");
  assert.equal(first.epistemicStatus, "validated");
  assert.equal(first.retention.stored, true);
  assert.equal(second.source, "brain_os");
  assert.equal(second.epistemicStatus, "validated");
  assert.equal(second.answer, first.answer);
  assert.equal(second.providerCalls, 0);
  assert.equal(second.knowledgeRef, first.retention.knowledgeRef);
  assert.equal(providerCalls, 1);

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  try {
    assert.equal(store.count, 1);
    const [record] = store.list();
    assert.equal(record.metadata.status, "validated");
    assert.deepEqual(record.metadata.evidenceRefs, [
      "independent-reference:brain-os-learning"
    ]);
    assert.equal(record.metadata.provenance.sourceRef, "qwen:qwen-test:request-validated");
  } finally {
    await store.close();
  }
});
