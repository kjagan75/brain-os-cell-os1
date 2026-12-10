const DEFAULT_TRANSLATION_MODEL = "qwen-mt-plus";
const DEFAULT_EXPLANATION_MODEL = "qwen-plus";

function required(value, name) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${name} is required`);
  return value.trim();
}

function responseText(payload, operation) {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error(`Qwen returned no text for ${operation}`);
  }
  return content.trim();
}

async function chatCompletion({ baseURL, apiKey, body, fetchImpl, timeoutMs, operation }) {
  const response = await fetchImpl(`${baseURL}/chat/completions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error?.message ?? payload?.message ?? `HTTP ${response.status}`;
    throw new Error(`Qwen ${operation} request failed: ${detail}`);
  }
  return payload;
}

/**
 * Optional Qwen adapter. No credentials, network calls or provider SDK are
 * required until a caller explicitly invokes one of the returned methods.
 */
export function createQwenLanguageAdapter({
  apiKey = process.env.DASHSCOPE_API_KEY ?? process.env.QWEN_API_KEY,
  baseURL = process.env.QWEN_BASE_URL,
  translationModel = process.env.QWEN_MT_MODEL ?? DEFAULT_TRANSLATION_MODEL,
  explanationModel = process.env.QWEN_EXPLANATION_MODEL ?? DEFAULT_EXPLANATION_MODEL,
  fetchImpl = globalThis.fetch,
  timeoutMs = 30000
} = {}) {
  const configuredKey = apiKey?.trim();
  const configuredBase = baseURL?.trim().replace(/\/+$/, "");
  if (typeof fetchImpl !== "function") throw new TypeError("fetch implementation is required");

  function assertConfigured() {
    required(configuredKey, "DASHSCOPE_API_KEY (or QWEN_API_KEY)");
    required(configuredBase, "QWEN_BASE_URL");
  }

  async function translateTamilToEnglish(tamilText) {
    const source = required(tamilText, "Tamil text");
    assertConfigured();
    const payload = await chatCompletion({
      baseURL: configuredBase,
      apiKey: configuredKey,
      fetchImpl,
      timeoutMs,
      operation: "translation",
      body: {
        model: translationModel,
        messages: [{ role: "user", content: source }],
        translation_options: { source_lang: "Tamil", target_lang: "English" },
        temperature: 0
      }
    });
    return Object.freeze({
      text: responseText(payload, "translation"),
      provider: "Alibaba Cloud Model Studio / Qwen-MT",
      model: payload.model ?? translationModel,
      requestId: payload.id ?? null,
      usage: payload.usage ?? null,
      epistemicStatus: "model_generated_unverified"
    });
  }

  async function explainTamilKural({ tamil, english }) {
    const source = required(tamil, "Tamil text");
    const rendering = required(english, "English rendering");
    assertConfigured();
    const payload = await chatCompletion({
      baseURL: configuredBase,
      apiKey: configuredKey,
      fetchImpl,
      timeoutMs,
      operation: "explanation",
      body: {
        model: explanationModel,
        messages: [
          {
            role: "system",
            content: "Explain the meaning of a Tamil Thirukkural in clear English. Separate direct meaning from interpretation. Identify ambiguity or uncertainty. Do not invent historical facts, claim a canonical translation, or treat the supplied English rendering as authoritative."
          },
          {
            role: "user",
            content: `Tamil couplet:\n${source}\n\nQwen-MT English rendering:\n${rendering}\n\nExplain the couplet in plain English. Label interpretive comments clearly.`
          }
        ],
        temperature: 0
      }
    });
    return Object.freeze({
      text: responseText(payload, "explanation"),
      provider: "Alibaba Cloud Model Studio / Qwen",
      model: payload.model ?? explanationModel,
      requestId: payload.id ?? null,
      usage: payload.usage ?? null,
      epistemicStatus: "model_generated_unverified"
    });
  }

  return Object.freeze({ translateTamilToEnglish, explainTamilKural });
}
