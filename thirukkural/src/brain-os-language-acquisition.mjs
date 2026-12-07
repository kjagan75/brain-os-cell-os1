import { contentFingerprint, BrainOsIngestionPipeline } from "../../brain-os/learning/ingestion.mjs";
import { analyseTamil } from "./tamil-language.mjs";
import { toBrainOsKnowledgeRecords } from "./brain-os-knowledge-adapter.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

function codePointSpan(text, token, fromIndex) {
  const points = Array.from(text);
  const target = Array.from(token);
  outer: for (let start = fromIndex; start <= points.length - target.length; start += 1) {
    for (let offset = 0; offset < target.length; offset += 1) {
      if (points[start + offset] !== target[offset]) continue outer;
    }
    return { start, end: start + target.length, next: start + target.length };
  }
  return null;
}

/**
 * Turn raw supplied Tamil text into evidence-linked candidate lexeme records.
 * Only entries recognised by the existing TLI analyser and carrying a reviewed
 * English gloss are admitted. Unknown words remain in the returned diagnostics.
 */
export function buildTamilAcquisitionRecords({ entries, source, recordedAt }) {
  if (!Array.isArray(entries) || entries.length === 0) throw new TypeError("entries must be a non-empty array");
  if (!source || !nonEmpty(source.sourceId) || !nonEmpty(source.sourceType) ||
      !nonEmpty(source.licence) || !nonEmpty(source.register)) {
    throw new TypeError("a registered source descriptor is required");
  }
  if (!nonEmpty(recordedAt) || !Number.isFinite(Date.parse(recordedAt))) {
    throw new TypeError("recordedAt must be an explicit ISO timestamp");
  }
  if (source.languages && !source.languages.map(tag => Intl.getCanonicalLocales(tag)[0]).includes("ta")) {
    throw new TypeError("source must allow Tamil (ta)");
  }

  const records = [];
  const diagnostics = [];
  const locators = new Set();

  for (const [entryIndex, entry] of entries.entries()) {
    if (!entry || !nonEmpty(entry.text) || !nonEmpty(entry.locator)) {
      throw new TypeError(`entries[${entryIndex}] requires text and a stable locator`);
    }
    if (locators.has(entry.locator)) throw new Error(`duplicate source locator: ${entry.locator}`);
    locators.add(entry.locator);

    const normalizedText = entry.text.normalize("NFC");
    const analysis = analyseTamil(normalizedText);
    let cursor = 0;
    const unknownTokens = [...analysis.unknownTokens];

    for (const token of analysis.tokens) {
      const span = codePointSpan(normalizedText, token.surface, cursor);
      if (!span) {
        diagnostics.push({ locator: entry.locator, token: token.surface, status: "unresolved", reason: "source span could not be located" });
        continue;
      }
      cursor = span.next;
      if (token.category === "unknown" || !nonEmpty(token.english)) {
        diagnostics.push({
          locator: entry.locator, token: token.surface, status: "unresolved",
          reason: token.category === "unknown" ? "unknown token" : "no reviewed English gloss in current lexicon",
          span: { start: span.start, end: span.end }
        });
        continue;
      }

      const evidenceRef = `${source.sourceId}#${entry.locator}:codepoints:${span.start}-${span.end}`;
      const identity = contentFingerprint({
        sourceId: source.sourceId, locator: entry.locator,
        position: token.position, surface: token.surface
      }).slice(0, 20);
      const claims = [{
        claimId: `claim:${identity}:category`,
        type: "lexical-category",
        value: token.category,
        confidence: 0.8,
        evidenceRefs: [evidenceRef]
      }];
      claims.push({
        claimId: `claim:${identity}:gloss`,
        type: "gloss",
        value: token.english,
        confidence: 0.6,
        evidenceRefs: [evidenceRef]
      });

      records.push({
        schemaVersion: 1,
        recordId: `ta:acquired:${identity}`,
        language: "ta",
        unitType: "lexeme",
        register: source.register,
        surface: token.surface,
        normalised: token.surface.normalize("NFC"),
        lemma: token.lemma ?? token.surface,
        claims,
        provenance: {
          sourceId: source.sourceId,
          sourceType: source.sourceType,
          locator: entry.locator,
          licence: source.licence,
          recordedAt
        },
        reviewStatus: "candidate",
        sourceSpan: { start: span.start, end: span.end }
      });
    }

    diagnostics.push({
      locator: entry.locator,
      status: "analysed",
      engine: analysis.engine,
      tokenCount: analysis.tokens.length,
      acquiredCount: records.filter(record => record.provenance.locator === entry.locator).length,
      unknownTokens
    });
  }

  return { records, diagnostics };
}

/**
 * Execute acquisition through the shared P2 ingestion lifecycle and E004.2B.
 * The caller supplies the existing durable repository and shared classifier.
 */
export async function runTamilAcquisition({
  entries, source, recordedAt, runId, sourceRegistry, repository,
  classificationStore, batchSize = 25
}) {
  if (!sourceRegistry || typeof sourceRegistry.register !== "function") {
    throw new TypeError("shared BRAIN-OS sourceRegistry is required");
  }
  sourceRegistry.register(source);
  const acquired = buildTamilAcquisitionRecords({ entries, source, recordedAt });
  const pipeline = new BrainOsIngestionPipeline({
    sourceRegistry,
    repository,
    classificationStore,
    adaptRecord: toBrainOsKnowledgeRecords
  });
  const run = await pipeline.ingest({
    runId, sourceId: source.sourceId, records: acquired.records, batchSize
  });
  return { ...acquired, run };
}
