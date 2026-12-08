import test from "node:test";
import assert from "node:assert/strict";
import { createQwenProvider } from "./qwen-provider.mjs";

test("Qwen adapter sends a chat-completions request and normalizes its response", async () => {
  let request;
  const provider = createQwenProvider({
    apiKey: "test-secret",
    baseUrl: "https://qwen.example/v1/",
    model: "Qwen/test",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: "request-123",
          model: "Qwen/test",
          choices: [{ message: { content: "  Answer from Qwen  " } }]
        })
      };
    }
  });

  const result = await provider.generate({ query: "Explain BRAIN-OS" });
  assert.equal(request.url, "https://qwen.example/v1/chat/completions");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.authorization, "Bearer test-secret");
  assert.equal(result.provider, "qwen");
  assert.equal(result.model, "Qwen/test");
  assert.equal(result.requestId, "request-123");
  assert.equal(result.text, "Answer from Qwen");
});

test("Qwen adapter requires explicit endpoint, model and credentials", () => {
  assert.throws(() => createQwenProvider({ apiKey: "", baseUrl: "https://example/v1", model: "test" }), /QWEN_API_KEY/);
  assert.throws(() => createQwenProvider({ apiKey: "key", baseUrl: "", model: "test" }), /QWEN_BASE_URL/);
  assert.throws(() => createQwenProvider({ apiKey: "key", baseUrl: "https://example/v1", model: "" }), /QWEN_MODEL/);
});

test("Qwen adapter surfaces provider errors", async () => {
  const provider = createQwenProvider({
    apiKey: "test-secret",
    baseUrl: "https://qwen.example/v1",
    model: "Qwen/test",
    fetchImpl: async () => ({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      json: async () => ({ error: { message: "rate limited" } })
    })
  });

  await assert.rejects(() => provider.generate({ query: "question" }), /Qwen request failed \(429\): rate limited/);
});
