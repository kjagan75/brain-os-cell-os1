import { BrainOsOnDemandAcquisition } from "./on-demand-acquisition.mjs";
import { createOllamaQwenProvider } from "./ollama-qwen-provider.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";

/**
 * Compose the shared BRAIN-OS retrieval/retention path with Qwen as its first
 * replaceable external provider. Provider configuration is deliberately lazy:
 * an existing BRAIN-OS memory hit must work even when Qwen credentials are absent.
 */
export function createQwenBrainOsRuntime({
  filePath,
  provider,
  providerOptions,
  openStore,
  validateCandidate,
  now,
  createId
} = {}) {
  const knowledge = createSqliteBrainOsKnowledgeAccess({ filePath, openStore });
  const qwenProvider = provider ?? {
    async generate(request) {
      // Instantiate only after BRAIN-OS has reported a knowledge miss.
      return createOllamaQwenProvider(providerOptions).generate(request);
    }
  };

  return new BrainOsOnDemandAcquisition({
    ...knowledge,
    provider: qwenProvider,
    ...(validateCandidate ? { validateCandidate } : {}),
    ...(now ? { now } : {}),
    ...(createId ? { createId } : {})
  });
}
