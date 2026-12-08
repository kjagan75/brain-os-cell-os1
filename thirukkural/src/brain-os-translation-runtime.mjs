import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { createQwenBrainOsRuntime } from "../../brain-os/learning/qwen-brain-runtime.mjs";
import { createThirukkuralReferenceValidator } from "./kural-reference-evaluator.mjs";

/**
 * Tamil translation is an application request through the shared BRAIN-OS
 * acquisition lifecycle. BRAIN-OS checks E004.1P/P3 first and calls Qwen only
 * when its own knowledge is insufficient. No per-request corpus ingestion.
 */
export async function translateWithBrainOs({
  text,
  filePath,
  provider,
  validateCandidate
} = {}) {
  if (typeof text !== "string" || !text.trim()) throw new TypeError("text is required");
  if (typeof filePath !== "string" || !filePath.trim()) throw new TypeError("filePath is required");

  const normalized = text.normalize("NFC").trim();
  const query = [
    "Translate the following Tamil text into natural, accurate English.",
    "Return two labelled sections: Translation and Explanation.",
    "Preserve the source meaning. Explain important phrases or imagery briefly.",
    "Do not invent historical or religious context that is not supported by the text.",
    "",
    "Tamil text:",
    normalized
  ].join("\n");

  const runtime = createQwenBrainOsRuntime({
    filePath,
    ...(provider ? { provider } : {}),
    validateCandidate: validateCandidate ?? createThirukkuralReferenceValidator()
  });
  const taskContext = {
    domain: "translation",
    sourceLanguage: "ta",
    targetLanguage: "en",
    inputText: normalized,
    allowRelatedContext: false
  };
  const response = await runtime.answer({ query, taskContext });

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  let totalPersistedRecords;
  try {
    totalPersistedRecords = store.count;
  } finally {
    await store.close();
  }

  return {
    task: "translate",
    sourceLanguage: "ta",
    targetLanguage: "en",
    input: normalized,
    result: {
      status: response.status === "answered" ? "candidate" : "unavailable",
      translation: response.answer,
      epistemicStatus: response.epistemicStatus ?? null
    },
    runtime: "BRAIN-OS E004.1P shared knowledge -> E004.2B classification -> P3 associative retrieval -> Qwen on memory miss",
    modelUsed: response.source === "external_model",
    source: response.source,
    acquisition: {
      status: response.status,
      providerCalls: response.providerCalls,
      error: response.error ?? null,
      epistemicStatus: response.epistemicStatus ?? null,
      retention: response.retention ?? null
    },
    knowledge: {
      totalPersistedRecords,
      retained: response.retention?.stored === true,
      knowledgeRef: response.retention?.knowledgeRef ?? response.knowledgeRef ?? null
    }
  };
}
