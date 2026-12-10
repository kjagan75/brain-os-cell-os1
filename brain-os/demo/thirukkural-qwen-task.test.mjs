import test from "node:test";
import assert from "node:assert/strict";
import { createQwenLanguageAdapter } from "../../thirukkural/src/qwen-language-model-adapter.mjs";
import { runQwenThirukkuralTask, DEFAULT_KURAL } from "./thirukkural-qwen-task.mjs";

function response(model, content, id) {
  return {
    ok: true,
    status: 200,
    async json() {
      return { id, model, choices: [{ message: { content } }], usage: { total_tokens: 42 } };
    }
  };
}

test("Qwen adapter sends Tamil to Qwen-MT and returns provider provenance", async () => {
  const calls = [];
  const adapter = createQwenLanguageAdapter({
    apiKey: "test-key",
    baseURL: "https://example.test/compatible-mode/v1",
    fetchImpl: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return response("qwen-mt-plus", "Learn what is worth learning.", "translation-1");
    }
  });
  const result = await adapter.translateTamilToEnglish(DEFAULT_KURAL);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.test/compatible-mode/v1/chat/completions");
  assert.equal(calls[0].body.model, "qwen-mt-plus");
  assert.deepEqual(calls[0].body.messages, [{ role: "user", content: DEFAULT_KURAL }]);
  assert.deepEqual(calls[0].body.translation_options, { source_lang: "Tamil", target_lang: "English" });
  assert.equal(result.text, "Learn what is worth learning.");
  assert.equal(result.model, "qwen-mt-plus");
  assert.equal(result.requestId, "translation-1");
  assert.equal(result.epistemicStatus, "model_generated_unverified");
});

test("Qwen explanation is a separate call and cannot be labelled verified", async () => {
  const calls = [];
  const adapter = createQwenLanguageAdapter({
    apiKey: "test-key",
    baseURL: "https://example.test/v1",
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body);
      return response("qwen-plus", "The couplet teaches that learning should shape conduct.", "explanation-1");
    }
  });
  const result = await adapter.explainTamilKural({
    tamil: DEFAULT_KURAL,
    english: "Learn what is worth learning."
  });
  assert.equal(calls[0].model, "qwen-plus");
  assert.equal(calls[0].messages[1].content.includes(DEFAULT_KURAL), true);
  assert.equal(calls[0].messages[1].content.includes("Learn what is worth learning."), true);
  assert.equal(result.epistemicStatus, "model_generated_unverified");
});

test("Qwen adapter fails closed when credentials or endpoint are missing", async () => {
  const adapter = createQwenLanguageAdapter({ apiKey: "", baseURL: "" });
  await assert.rejects(() => adapter.translateTamilToEnglish(DEFAULT_KURAL), /DASHSCOPE_API_KEY/);
});

test("end-to-end task uses shared cognitive plan before invoking translation then explanation", async () => {
  const calls = [];
  const adapter = {
    async translateTamilToEnglish(tamil) {
      calls.push(["translate", tamil]);
      return { text: "A real model translation.", provider: "mock-qwen-mt", model: "qwen-mt-plus", epistemicStatus: "model_generated_unverified" };
    },
    async explainTamilKural(input) {
      calls.push(["explain", input.tamil, input.english]);
      return { text: "A separate model explanation.", provider: "mock-qwen", model: "qwen-plus", epistemicStatus: "model_generated_unverified" };
    }
  };
  const result = await runQwenThirukkuralTask({ adapter, allowExternalProviderCalls: true });
  assert.equal(result.input.text, DEFAULT_KURAL);
  assert.equal(result.output.translation.text, "A real model translation.");
  assert.equal(result.output.explanation.text, "A separate model explanation.");
  assert.deepEqual(calls.map(call => call[0]), ["translate", "explain"]);
  assert.equal(result.cognitivePlanning.engine, "brain-os-general-cognitive-engine");
  assert.deepEqual(result.cognitivePlanning.planning.plan.actions.map(item => item.actionId), [
    "language.identify-tamil-source",
    "language.translate-with-qwen",
    "language.explain-with-qwen"
  ]);
  assert.equal(result.cognitivePlanning.execution.status, "not_started");
  assert.equal(result.execution.status, "completed");
  assert.equal(result.execution.externallyExecuted, true);
  assert.equal(result.validation.status, "not_independently_verified");
  assert.equal(result.validation.humanReviewRequired, true);
});

test("external provider calls require explicit caller consent", async () => {
  const adapter = {
    async translateTamilToEnglish() { throw new Error("must not be called"); },
    async explainTamilKural() { throw new Error("must not be called"); }
  };
  await assert.rejects(() => runQwenThirukkuralTask({ adapter }), /explicit allowExternalProviderCalls/);
});

test("CLI input default is the Kural 391 text", () => {
  assert.match(DEFAULT_KURAL, /கற்க கசடறக் கற்பவை கற்றபின் நிற்க அதற்குத் தக/);
});
