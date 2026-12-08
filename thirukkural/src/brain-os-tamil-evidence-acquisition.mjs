import { SqliteIngestionRepository } from "../../e0041p/src/sqlite-ingestion-repository.mjs";
import { KnowledgeClassification } from "../../e0042b/src/knowledge-classification.mjs";
import { BrainOsSourceRegistry } from "../../brain-os/learning/ingestion.mjs";
import { runLanguageAcquisition } from "./brain-os-language-acquisition-core.mjs";
import { toBrainOsKnowledgeRecords } from "./brain-os-knowledge-adapter.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const isHttps = value => {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
};

/**
 * Admit externally sourced Tamil lexical evidence through the shared P2/E004
 * pipeline. The caller must independently verify each source locator. Claims
 * remain hypotheses; this adapter never approves linguistic truth.
 */
export async function acquireTamilEvidence({
  source, entries, filePath, verifyEvidence, recordedAt = new Date().toISOString(),
  runId, batchSize = 25
}) {
  if (!source || !nonEmpty(source.sourceId) || !nonEmpty(source.name) ||
      source.sourceType !== "external_reference" || !nonEmpty(source.licence) ||
      !isHttps(source.uri) || source.languages?.includes("ta") !== true) {
    throw new TypeError("source must identify an HTTPS external reference, licence and Tamil language scope");
  }
  if (!Array.isArray(entries) || entries.length === 0) throw new TypeError("entries must be a non-empty array");
  if (typeof verifyEvidence !== "function") throw new TypeError("an independent verifyEvidence callback is required");
  if (!nonEmpty(filePath)) throw new TypeError("filePath is required");
  if (!nonEmpty(runId)) throw new TypeError("runId is required");
  if (!nonEmpty(recordedAt) || !Number.isFinite(Date.parse(recordedAt))) {
    throw new TypeError("recordedAt must be an ISO timestamp");
  }

  const locators = new Set();
  for (const [index, entry] of entries.entries()) {
    if (!entry || !nonEmpty(entry.locator) || !isHttps(entry.locator) ||
        !nonEmpty(entry.text) || !Array.isArray(entry.tokens) || entry.tokens.length === 0) {
      throw new TypeError(`entries[${index}] requires an HTTPS locator, source text and analysed tokens`);
    }
    if (locators.has(entry.locator)) throw new Error("duplicate evidence locator");
    locators.add(entry.locator);
    for (const token of entry.tokens) {
      if (!token || !nonEmpty(token.surface) || !nonEmpty(token.category) ||
          !nonEmpty(token.english) || !nonEmpty(token.lemma)) {
        throw new TypeError("each lexical token requires surface, lemma, category and English gloss");
      }
      if (!entry.text.normalize("NFC").includes(token.surface.normalize("NFC"))) {
        throw new Error(`token surface is not present in source text: ${token.surface}`);
      }
    }
    let verified = false;
    try {
      verified = await verifyEvidence(entry.locator, { source, entry }) === true;
    } catch {
      verified = false;
    }
    if (!verified) throw new Error(`independent evidence verification failed: ${entry.locator}`);
  }

  const analyse = text => {
    const entry = entries.find(item => item.text.normalize("NFC") === text.normalize("NFC"));
    if (!entry) throw new Error("source text does not match a verified entry");
    return {
      language: "ta",
      engine: "verified-source-token-adapter",
      tokens: entry.tokens.map((token, index) => ({ ...token, position: index + 1 }))
    };
  };

  const repository = await new SqliteIngestionRepository({ filePath }).open();
  try {
    return await runLanguageAcquisition({
      entries: entries.map(({ locator, text }) => ({ locator, text })),
      source: { ...source, register: source.register ?? "standard", languages: ["ta"] },
      recordedAt,
      language: "ta",
      analyse,
      runId,
      sourceRegistry: new BrainOsSourceRegistry(),
      repository,
      classificationStore: new KnowledgeClassification(),
      batchSize,
      adaptRecord: toBrainOsKnowledgeRecords
    });
  } finally {
    await repository.close();
  }
}
