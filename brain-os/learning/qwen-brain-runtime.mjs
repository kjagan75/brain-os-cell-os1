import { BrainOsOnDemandAcquisition } from "./on-demand-acquisition.mjs";
import { createOllamaQwenProvider } from "./ollama-qwen-provider.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";

/**
 * Compose shared BRAIN-OS memory with local Qwen through Ollama by default.
 * Provider creation is lazy so memory hits work even if Ollama is not running.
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
