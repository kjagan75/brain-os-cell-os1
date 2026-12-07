import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BrainOsKnowledgeRuntime } from "../../brain-os/runtime/knowledge-runtime.mjs";
import { createKuralOneKnowledgeSeed, KURAL_ONE_TAMIL } from "../src/brain-os-kural1-seed.mjs";
import { runKuralOneThroughBrainOs } from "../src/brain-os-kural1-runtime.mjs";

async function filePath(t) {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-kural1-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return join(directory, "knowledge.sqlite");
}

test("Kural 1 candidate is persisted, restored and retrieved through shared BRAIN-OS", async t => {
  const result = await runKuralOneThroughBrainOs({ filePath: await filePath(t) });
  assert.equal(result.engine, "BRAIN-OS shared durable knowledge runtime");
  assert.equal(result.request, KURAL_ONE_TAMIL);
  assert.equal(result.response.status, "candidate-retrieved-after-restart");
  assert.equal(
    result.response.translationCandidate,
    "Just as A is the first of all letters, the Primordial One is the first principle of the world."
  );
  assert.match(result.response.interpretiveNotes, /religious and philosophical interpretations may differ/);
  assert.equal(result.response.epistemicStatus, "hypothesis");
  assert.equal(result.response.reviewed, false);
  assert.equal(result.response.retrievalMethod, "deterministic-token-overlap-and-explicit-relation-traversal");
  assert.equal(result.response.directMatches[0].id, "thirukkural:kural-0001:tamil");
  assert.equal(result.response.relationPath.length, 1);
  assert.equal(result.response.relationPath[0].status, "proposed");
});

test("shared runtime ingestion is idempotent for the same Kural 1 seed", async t => {
  const seed = createKuralOneKnowledgeSeed();
  const runtime = await new BrainOsKnowledgeRuntime({ filePath: await filePath(t) }).open();
  const first = await runtime.ingest(seed);
  const second = await runtime.ingest(seed);
  assert.deepEqual(
    [first.recordsInserted, first.relationsInserted],
    [3, 2]
  );
  assert.deepEqual(
    [second.recordsInserted, second.recordsAlreadyPresent, second.relationsInserted, second.relationsAlreadyPresent],
    [0, 3, 0, 2]
  );
  assert.deepEqual(second.totals, { records: 3, relations: 2 });
  await runtime.close();
});

test("runtime refuses conflicting knowledge IDs instead of overwriting records", async t => {
  const seed = createKuralOneKnowledgeSeed();
  const runtime = await new BrainOsKnowledgeRuntime({ filePath: await filePath(t) }).open();
  await runtime.ingest(seed);
  const conflict = structuredClone(seed.records[0]);
  conflict.content = "Different Tamil source text";
  await assert.rejects(runtime.ingest({ records: [conflict] }), /knowledge id conflict/);
  await runtime.close();
});
