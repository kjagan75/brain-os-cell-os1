import { BrainOsOnDemandAcquisition } from "./on-demand-acquisition.mjs";
import { createEvidenceValidationPolicy } from "./evidence-validation.mjs";
import { createOllamaQwenProvider } from "./ollama-qwen-provider.mjs";
import { createSqliteBrainOsKnowledgeAccess } from "./sqlite-knowledge-access.mjs";

/**
 * Compose shared BRAIN-OS memory with local Qwen through Ollama by default.
 * Provider creation is lazy so memory hits work even if Ollama is not running.
 * Supply evidenceValidation to enable the common P4 evidence policy; without
 * an independently verified evidence resolver, candidates remain hypotheses.
 */
export function createQwenBrainOsRuntime({
  filePath,
  provider,
  providerOptions,
  openStore,
  validateCandidate,
  evidenceValidation,
  now,
  createId
} = {}) {
  if (validateCandidate && evidenceValidation) {
    throw new TypeError("provide validateCandidate or evidenceValidation, not both");
  }
  const knowledge = createSqliteBrainOsKnowledgeAccess({ filePath, openStore });
  const qwenProvider = provider ?? {
    async generate(request) {
      // Instantiate only after BRAIN-OS has reported a knowledge miss.
      return createOllamaQwenProvider(providerOptions).generate(request);
    }
  };
  const evidenceValidator = evidenceValidation
    ? createEvidenceValidationPolicy(evidenceValidation)
    : validateCandidate;

  return new BrainOsOnDemandAcquisition({
    ...knowledge,
    provider: qwenProvider,
    ...(evidenceValidator ? { validateCandidate: evidenceValidator } : {}),
    ...(now ? { now } : {}),
    ...(createId ? { createId } : {})
  });
}
