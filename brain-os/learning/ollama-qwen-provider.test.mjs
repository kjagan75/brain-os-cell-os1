import test from "node:test";
import assert from "node:assert/strict";
import { createOllamaQwenProvider } from "./ollama-qwen-provider.mjs";

test("local Qwen adapter calls Ollama without API credentials", async () => {
  let request;
  const provider = createOllamaQwenProvider({
    host: "http://localhost:11434/",
    model: "qwen3:4b",
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({
        model: "qwen3:4b",
        message: { content: " Local Qwen answer " }
      }) };
    }
  });
  const result = await provider.generate({ query: "Explain BRAIN-OS" });
  assert.equal(request.url, "http://localhost:11434/api/chat");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers.authorization, undefined);
  const body = JSON.parse(request.options.body);
  assert.equal(body.stream, false);
  assert.equal(body.think, false);
  assert.equal(body.options.num_predict, 256);
  assert.equal(result.provider, "qwen-local");
  assert.equal(result.model, "qwen3:4b");
  assert.equal(result.text, "Local Qwen answer");
});

test("local Qwen adapter reports Ollama errors", async () => {
  const provider = createOllamaQwenProvider({
    fetchImpl: async () => ({ ok: false, status: 404, statusText: "Not Found", json: async () => ({ error: "model not found" }) })
  });
  await assert.rejects(() => provider.generate({ query: "question" }), /Local Qwen request failed \(404\): model not found/);
});
