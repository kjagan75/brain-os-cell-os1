import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { translateWithBrainOs } from "../src/brain-os-translation-runtime.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";

test("runs Tamil-to-English through shared ingestion and E004 SQLite retrieval", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  const input = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";
  const response = await translateWithBrainOs({ text: input, filePath });

  assert.equal(response.input, input);
  assert.equal(response.result.status, "candidate");
  assert.equal(response.result.translation,
    "Just as the letter A is first among all letters, the Primordial One is first in the world.");
  assert.equal(response.runtime.includes("P2 ingestion"), true);
  assert.equal(response.acquisition.status, "completed");
  assert.equal(response.acquisition.acceptedLexemes, 7);
  assert.equal(response.knowledge.lexicalEntriesUsed, 7);
  assert.deepEqual(response.knowledge.evidenceStatus, ["hypothesis"]);

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  assert.equal(store.count, 14);
  assert.equal(store.list().every(item => item.metadata.status === "hypothesis"), true);
  await store.close();
});

test("abstains when input tokens have no acquired lexical evidence", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-unknown-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const response = await translateWithBrainOs({
    text: "அறியாதசொல் விண்கலம்",
    filePath: join(directory, "brain-os.sqlite")
  });
  assert.equal(response.result.status, "partial");
  assert.deepEqual(response.result.unknownTokens, ["அறியாதசொல்", "விண்கலம்"]);
  assert.equal(response.knowledge.lexicalEntriesUsed, 0);
});

test("retrieves persisted knowledge on a separate runtime invocation", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-repeat-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  const first = await translateWithBrainOs({ text: "நான் வீட்டிற்கு செல்கிறேன்", filePath });
  const second = await translateWithBrainOs({ text: "நான் வீட்டிற்கு செல்கிறேன்", filePath });
  assert.equal(first.result.translation, "I am going home.");
  assert.equal(second.result.translation, "I am going home.");
  assert.ok(second.knowledge.totalPersistedRecords >= first.knowledge.totalPersistedRecords);
});
