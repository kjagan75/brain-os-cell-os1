import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { translateWithBrainOs } from "../src/brain-os-translation-runtime.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";

test("Tamil translation asks Qwen only after the shared BRAIN-OS store misses", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-qwen-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  const input = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";
  let providerCalls = 0;
  const provider = {
    generate: async () => {
      providerCalls += 1;
      return {
        provider: "qwen",
        model: "qwen-test",
        requestId: "translation-1",
        text: "Translation: As the letter A is first among all letters, the Primordial One is first in the world.\nExplanation: The couplet compares the first letter with the first principle of the world."
      };
    }
  };

  const response = await translateWithBrainOs({ text: input, filePath, provider });
  assert.equal(response.input, input);
  assert.equal(response.result.status, "candidate");
  assert.match(response.result.translation, /letter A is first/);
  assert.equal(response.runtime.includes("P3 associative retrieval"), true);
  assert.equal(response.source, "external_model");
  assert.equal(response.acquisition.providerCalls, 1);
  assert.equal(response.result.epistemicStatus, "hypothesis");
  assert.equal(response.knowledge.totalPersistedRecords, 1);
  assert.equal(providerCalls, 1);

  // A model hypothesis remains recorded, but is not reused as validated knowledge.
  const repeated = await translateWithBrainOs({ text: input, filePath, provider });
  assert.equal(repeated.source, "external_model");
  assert.equal(repeated.acquisition.providerCalls, 1);
  assert.equal(repeated.result.epistemicStatus, "hypothesis");
  assert.equal(repeated.knowledge.totalPersistedRecords, 2);
  assert.equal(providerCalls, 2);
});

test("unverified Tamil translation hypotheses are not reused as trusted answers", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-reuse-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  const input = "நான் வீட்டிற்கு செல்கிறேன்";
  let providerCalls = 0;
  const provider = {
    generate: async () => {
      providerCalls += 1;
      return {
        provider: "qwen",
        model: "qwen-test",
        text: "Translation: I am going home.\nExplanation: The speaker says they are going to their home."
      };
    }
  };

  const first = await translateWithBrainOs({ text: input, filePath, provider });
  const second = await translateWithBrainOs({ text: input, filePath, provider });
  assert.equal(first.source, "external_model");
  assert.equal(second.source, "external_model");
  assert.equal(second.result.translation, first.result.translation);
  assert.equal(second.result.epistemicStatus, "hypothesis");
  assert.equal(second.acquisition.providerCalls, 1);
  assert.equal(providerCalls, 2);

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  assert.equal(store.count, 2);
  await store.close();
});

test("translation does not start acquisition when the external provider is unavailable", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-offline-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const response = await translateWithBrainOs({
    text: "அறியாதசொல் விண்கலம்",
    filePath: join(directory, "brain-os.sqlite"),
    provider: { generate: async () => { throw new Error("offline"); } }
  });
  assert.equal(response.result.status, "unavailable");
  assert.equal(response.result.translation, null);
  assert.equal(response.source, "none");
  assert.equal(response.knowledge.totalPersistedRecords, 0);
});


test("new Tamil inputs receive no unrelated translation examples as Qwen context", async t => {
  const directory = await mkdtemp(join(tmpdir(), "brain-os-translation-isolation-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "brain-os.sqlite");
  const contexts = [];
  const provider = {
    generate: async request => {
      contexts.push(request.context ?? null);
      return { provider: "qwen", model: "qwen-test", text: "Translation: candidate\\nExplanation: candidate" };
    }
  };
  await translateWithBrainOs({ text: "முதல் தமிழ் உள்ளீடு", filePath, provider });
  await translateWithBrainOs({ text: "இரண்டாவது தமிழ் உள்ளீடு", filePath, provider });
  assert.equal(contexts.length, 2);
  assert.equal(contexts[0].domain, "translation");
  assert.equal(contexts[0].inputText, "முதல் தமிழ் உள்ளீடு");
  assert.equal(contexts[1].domain, "translation");
  assert.equal(contexts[1].inputText, "இரண்டாவது தமிழ் உள்ளீடு");
  assert.equal(JSON.stringify(contexts).includes("answer for"), false);
});
