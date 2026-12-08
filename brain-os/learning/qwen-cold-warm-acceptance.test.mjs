import test from "node:test";
import assert from "node:assert/strict";
import { createQwenBrainOsRuntime } from "./qwen-brain-runtime.mjs";

function createReopeningStore() {
  const records = [];
  let opens = 0;
  let closes = 0;

  return {
    records,
    get opens() { return opens; },
    get closes() { return closes; },
    async openStore() {
      opens += 1;
      return {
        list: () => structuredClone(records),
        listRelations: () => [],
        add: async input => {
          if (records.some(record => record.id === input.id)) {
            throw new Error("duplicate knowledge record id");
          }
          const record = {
            ...structuredClone(input),
            createdAt: "2026-12-08T00:00:00.000Z"
          };
          records.push(record);
          return structuredClone(record);
        },
        close: async () => { closes += 1; }
      };
    }
  };
}

function sequentialIds() {
  let next = 0;
  return () => `cold-warm-${++next}`;
}

test("cold Qwen hypothesis is retained but never mistaken for a validated warm hit", async () => {
  const store = createReopeningStore();
  let providerCalls = 0;
  const runtime = createQwenBrainOsRuntime({
    openStore: store.openStore,
    createId: sequentialIds(),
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
  assert.equal(store.records.length, 2);
  assert.ok(store.records.every(record => record.metadata.status === "hypothesis"));
  assert.equal(store.opens, store.closes);
});

test("cold evidence-validated knowledge is reused from the reopened shared store without another Qwen call", async () => {
  const store = createReopeningStore();
  let providerCalls = 0;
  const runtime = createQwenBrainOsRuntime({
    openStore: store.openStore,
    createId: sequentialIds(),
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
  assert.equal(store.records.length, 1);
  assert.equal(store.records[0].metadata.status, "validated");
  assert.deepEqual(store.records[0].metadata.evidenceRefs, [
    "independent-reference:brain-os-learning"
  ]);
  assert.equal(second.source, "brain_os");
  assert.equal(second.epistemicStatus, "validated");
  assert.equal(second.answer, first.answer);
  assert.equal(second.providerCalls, 0);
  assert.equal(second.knowledgeRef, store.records[0].id);
  assert.equal(providerCalls, 1);
  assert.equal(store.opens, store.closes);
});
