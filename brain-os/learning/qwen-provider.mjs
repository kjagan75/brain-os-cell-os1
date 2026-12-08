const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

/**
 * Qwen chat-completions adapter. The base URL and model are configurable so
 * hosted QwenCloud and a compatible local Qwen endpoint can use the same
 * provider contract.
 */
export function createQwenProvider({
  apiKey = process.env.QWEN_API_KEY,
  baseUrl = process.env.QWEN_BASE_URL,
  model = process.env.QWEN_MODEL,
  fetchImpl = globalThis.fetch,
  timeoutMs = 30000
} = {}) {
  if (!nonEmpty(apiKey)) throw new Error("QWEN_API_KEY is required");
  if (!nonEmpty(baseUrl)) throw new Error("QWEN_BASE_URL is required");
  if (!nonEmpty(model)) throw new Error("QWEN_MODEL is required");
  if (typeof fetchImpl !== "function") throw new Error("fetch is not available; provide fetchImpl");
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) throw new RangeError("timeoutMs must be a positive integer");

  const endpoint = baseUrl.trim().replace(/\/+$/, "").endsWith("/chat/completions")
    ? baseUrl.trim().replace(/\/+$/, "")
    : `${baseUrl.trim().replace(/\/+$/, "")}/chat/completions`;

  return {
    providerId: "qwen",
    async generate({ query, context = null, signal } = {}) {
      if (!nonEmpty(query)) throw new TypeError("query is required");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error("Qwen request timed out")), timeoutMs);
      const abort = () => controller.abort(signal.reason);
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });

      try {
        const response = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            authorization: `Bearer ${apiKey}`,
            "content-type": "application/json"
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: "system",
                content: "You are an external knowledge provider for BRAIN-OS. Answer the user's request clearly. Distinguish established facts from uncertainty. Do not invent citations or claim that a fact is verified when you cannot support it. BRAIN-OS will independently decide what to retain."
              },
              {
                role: "user",
                content: context
                  ? `Relevant BRAIN-OS context (may be incomplete):\n${context}\n\nRequest:\n${query}`
                  : query
              }
            ],
            temperature: 0.2
          }),
          signal: controller.signal
        });

        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const detail = payload?.error?.message ?? payload?.message ?? response.statusText ?? "unknown error";
          throw new Error(`Qwen request failed (${response.status}): ${detail}`);
        }
        const text = payload?.choices?.[0]?.message?.content;
        if (!nonEmpty(text)) throw new Error("Qwen returned an empty or unsupported response");

        return {
          provider: "qwen",
          model: nonEmpty(payload?.model) ? payload.model : model,
          requestId: nonEmpty(payload?.id) ? payload.id : null,
          text: text.trim()
        };
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      }
    }
  };
}
