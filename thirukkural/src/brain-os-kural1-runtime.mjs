import { BrainOsKnowledgeRuntime } from "../../brain-os/runtime/knowledge-runtime.mjs";
import { createKuralOneKnowledgeSeed } from "./brain-os-kural1-seed.mjs";

/**
 * Execute the Kural 1 request through the shared BRAIN-OS runtime.
 * The current Tamil prototype supplies a candidate record; the shared core
 * persists it, restores it after restart and retrieves its connected notes.
 */
export async function runKuralOneThroughBrainOs({ filePath, input } = {}) {
  if (typeof filePath !== "string" || !filePath.trim()) throw new Error("filePath is required");
  const seed = createKuralOneKnowledgeSeed(input);
  const writer = await new BrainOsKnowledgeRuntime({ filePath }).open();
  const ingestion = await writer.ingest({ records: seed.records, relations: seed.relations });
  await writer.close();

  const reader = await new BrainOsKnowledgeRuntime({ filePath }).open();
  try {
    const retrievalQuery = "அகர";
    const retrieval = reader.search(retrievalQuery, { maxHops: 2, limit: 10 });
    const translation = retrieval.related.find(item => item.record.id === "thirukkural:kural-0001:translation-candidate");
    const notes = retrieval.related.find(item => item.record.id === "thirukkural:kural-0001:interpretive-notes");
    return {
      engine: "BRAIN-OS shared durable knowledge runtime",
      request: seed.input,
      ingestion,
      response: {
        status: translation ? "candidate-retrieved-after-restart" : "not-found",
        retrievalQuery,
        translationCandidate: translation?.record.content ?? null,
        interpretiveNotes: notes?.record.content ?? null,
        epistemicStatus: translation?.record.status ?? null,
        reviewed: false,
        translationSource: seed.translationSource,
        confidence: seed.confidence,
        retrievalMethod: retrieval.method,
        directMatches: retrieval.directMatches.map(item => ({
          id: item.record.id,
          content: item.record.content,
          score: item.score
        })),
        relationPath: translation?.path ?? []
      }
    };
  } finally {
    await reader.close();
  }
}
