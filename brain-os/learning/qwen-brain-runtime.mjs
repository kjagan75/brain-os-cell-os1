import { BrainOsOnDemandAcquisition } from "./on-demand-acquisition.mjs";
import { createQwenProvider } from "./qwen-provider.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";

/**
 * Compose the shared BRAIN-OS retrieval/retention path with Qwen as its first
 * replaceable external provider. The core always checks E004.1P/P3 first.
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
  return new BrainOsOnDemandAcquisition({
    ...knowledge,
    provider: provider ?? createQwenProvider(providerOptions),
    ...(validateCandidate ? { validateCandidate } : {}),
    ...(now ? { now } : {}),
    ...(createId ? { createId } : {})
  });
}
