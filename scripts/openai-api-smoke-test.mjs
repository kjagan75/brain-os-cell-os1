#!/usr/bin/env node
/**
 * Minimal, one-request OpenAI Responses API smoke test. Re-run after Actions secret setup.
 *
 * Required: OPENAI_API_KEY
 * Optional: OPENAI_MODEL (defaults to the model shown in the OpenAI API quickstart)
 *
 * This is an external capability check only. It does not participate in or
 * alter BRAIN-OS learning, memory, or persistence.
 */

const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) {
  console.error("FAIL: OPENAI_API_KEY is not set in this environment.");
  process.exit(2);
}

const model = process.env.OPENAI_MODEL || "gpt-6.3-astra";

try {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: "Reply with exactly: BRAIN-OS API connection OK.",
      max_output_tokens: 40,
    }),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = payload?.error ?? {};
    console.error(`FAIL: HTTP ${response.status}; error type: ${error.type ?? "unknown"}; code: ${error.code ?? "not-provided"}.`);
    if (response.status === 401) {
      console.error("Check that the Codespaces secret is named OPENAI_API_KEY and that the key is valid.");
    } else if (response.status === 403 || response.status === 404) {
      console.error("Check API project permissions, model access, and the OPENAI_MODEL setting.");
    }
    process.exit(1);
  }

  const outputText = (payload.output ?? [])
    .flatMap((item) => item.content ?? [])
    .filter((item) => item.type === "output_text")
    .map((item) => item.text)
    .join("\n");

  console.log("PASS: OpenAI Responses API request succeeded.");
  console.log(`Model: ${payload.model ?? model}`);
  console.log(`Response: ${outputText || "(no text returned)"}`);
  if (payload.usage) {
    console.log(`Tokens: input=${payload.usage.input_tokens ?? "?"}, output=${payload.usage.output_tokens ?? "?"}, total=${payload.usage.total_tokens ?? "?"}`);
  }
  console.log("API key: present (value never displayed).");
} catch (error) {
  console.error(`FAIL: network/request error: ${error?.name ?? "Error"}.`);
  process.exit(1);
}
