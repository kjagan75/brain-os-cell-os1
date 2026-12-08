import { createOllamaQwenProvider } from "./ollama-qwen-provider.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

/**
 * Adapts the existing lazy local Qwen/Ollama provider to the shared
 * application-neutral cognitive provider port.
 *
 * Retrieved memory is forwarded only as explicitly labelled untrusted data.
 * This adapter does not validate, promote or retain model output.
 */
export function createQwenCognitiveProvider({
  provider,
  providerOptions,
  createProvider = createOllamaQwenProvider
} = {}) {
  if (provider !== undefined && typeof provider?.generate !== "function") {
    throw new TypeError("provider.generate is required when a provider is supplied");
  }
  if (typeof createProvider !== "function") throw new TypeError("createProvider must be a function");

  let resolvedProvider = provider ?? null;
  const getProvider = () => {
    if (!resolvedProvider) resolvedProvider = createProvider(providerOptions);
    if (typeof resolvedProvider?.generate !== "function") {
      throw new TypeError("created Qwen provider must implement generate");
    }
    return resolvedProvider;
  };

  return {
    providerId: "qwen-local",
    async generate({ requestId, query, untrustedContext = null, signal } = {}) {
      if (!nonEmpty(query)) throw new TypeError("query is required");
      let context = null;
      if (untrustedContext !== null && untrustedContext !== undefined) {
        if (!untrustedContext || typeof untrustedContext !== "object" ||
            untrustedContext.trust !== "untrusted" ||
            typeof untrustedContext.content !== "string") {
          throw new TypeError("untrustedContext must be labelled untrusted and contain text");
        }
        context = {
          trust: "untrusted",
          content: untrustedContext.content
        };
      }

      const candidate = await getProvider().generate({
        requestId,
        query: query.trim(),
        context,
        signal
      });
      if (!candidate || !nonEmpty(candidate.text) || !nonEmpty(candidate.model)) {
        throw new TypeError("Qwen provider returned malformed candidate data");
      }
      return {
        provider: nonEmpty(candidate.provider) ? candidate.provider : "qwen-local",
        model: candidate.model.trim(),
        text: candidate.text.trim(),
        requestId: nonEmpty(candidate.requestId) ? candidate.requestId : requestId ?? null
      };
    }
  };
}
