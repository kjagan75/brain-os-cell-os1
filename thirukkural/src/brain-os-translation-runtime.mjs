import { createHash } from "node:crypto";
import { SqliteIngestionRepository } from "../../e0041p/src/sqlite-ingestion-repository.mjs";
import { SqliteKnowledgeStore } from "../../e0041p/src/sqlite-knowledge-store.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { runTamilAcquisition } from "./brain-os-language-acquisition.mjs";
import { translateTamilSentence } from "./tamil-language.mjs";

const SOURCE = {
  sourceId: "brain-os:prototype-tamil-lexicon",
  name: "Existing BRAIN-OS Tamil prototype lexicon",
  sourceType: "dictionary",
  licence: "internal-prototype",
  uri: "repo://thirukkural/src/tamil-language.mjs",
  register: "mixed",
  languages: ["ta"]
};

const sha = value => createHash("sha256").update(value.normalize("NFC")).digest("hex");

function readAcquiredLexicon(records) {
  const lexicon = new Map();
  for (const record of records) {
    let payload;
    try { payload = JSON.parse(record.content); } catch { continue; }
    if (payload.language !== "ta" || payload.unitType !== "lexeme" || !payload.surface) continue;
    if (!["hypothesis", "validated"].includes(record.metadata.status)) continue;
    const current = lexicon.get(payload.surface) ?? {
      surface: payload.surface, lemma: payload.lemma, status: record.metadata.status,
      evidenceRefs: record.metadata.evidenceRefs ?? []
    };
    if (payload.claim?.type === "lexical-category") current.category = payload.claim.value;
    if (payload.claim?.type === "gloss") current.english = payload.claim.value;
    if (record.metadata.status === "validated") current.status = "validated";
    current.evidenceRefs = [...new Set([...current.evidenceRefs, ...(record.metadata.evidenceRefs ?? [])])];
    lexicon.set(payload.surface, current);
  }
  return new Map([...lexicon].filter(([, value]) => value.category && value.english));
}

/**
 * Execute translation through shared P2 ingestion and the E004.1P SQLite store.
 * Lexical recognition/glosses must be retrievable from persisted BRAIN-OS
 * knowledge. The Tamil adapter supplies the current bounded grammar composer.
 */
export async function translateWithBrainOs({ text, filePath }) {
  if (typeof text !== "string" || !text.trim()) throw new TypeError("text is required");
  if (typeof filePath !== "string" || !filePath.trim()) throw new TypeError("filePath is required");

  const normalized = text.normalize("NFC").trim();
  const runStamp = new Date().toISOString();
  const digest = sha(normalized);
  const runId = `run:translation:${digest.slice(0, 16)}:${Date.now()}`;
  const repository = await new SqliteIngestionRepository({ filePath }).open();
  let acquisition;
  try {
    acquisition = await runTamilAcquisition({
      entries: [{ locator: `request:${runId}`, text: normalized }],
      source: { ...SOURCE },
      recordedAt: runStamp,
      runId,
      sourceRegistry: new BrainOsSourceRegistry(),
      repository,
      classificationStore: new KnowledgeClassification(),
      batchSize: 100
    });
  } finally {
    await repository.close();
  }

  const store = await new SqliteKnowledgeStore({ filePath }).open();
  try {
    const allRecords = store.list();
    const lexicalKnowledge = readAcquiredLexicon(allRecords);
    const result = translateTamilSentence(normalized, { lexicalKnowledge });
    const used = result.analysis?.filter(token => token.knowledgeStatus && token.knowledgeStatus !== "unresolved").map(token => ({
      surface: token.surface,
      status: token.knowledgeStatus,
      evidenceRefs: token.evidenceRefs ?? []
    })) ?? [];
    return {
      task: "translate",
      sourceLanguage: "ta",
      targetLanguage: "en",
      input: normalized,
      result,
      runtime: "BRAIN-OS shared P2 ingestion -> E004.2B classification -> E004.1P SQLite retrieval -> Tamil grammar composition",
      modelUsed: false,
      acquisition: {
        status: acquisition.run.status,
        acceptedLexemes: acquisition.run.accepted,
        unresolvedTokens: acquisition.diagnostics.flatMap(item => item.unknownTokens ?? [])
      },
      knowledge: {
        totalPersistedRecords: allRecords.length,
        lexicalEntriesAvailable: lexicalKnowledge.size,
        lexicalEntriesUsed: used.length,
        evidenceStatus: [...new Set(used.map(item => item.status))]
      }
    };
  } finally {
    await store.close();
  }
}
