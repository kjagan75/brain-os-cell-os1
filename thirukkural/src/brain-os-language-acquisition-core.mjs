import { contentFingerprint, BrainOsIngestionPipeline } from "../../brain-os/learning/ingestion.mjs";
import { toBrainOsKnowledgeRecords } from "./brain-os-knowledge-adapter.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const canonicalLanguage = value => {
  if (!nonEmpty(value)) throw new TypeError("language must be a BCP-47 language tag");
  try { return Intl.getCanonicalLocales(value)[0]; }
  catch { throw new TypeError("language must be a valid BCP-47 language tag"); }
};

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
 * Language-neutral acquisition. A language analyser is supplied by the caller;
 * every resulting record is adapted into the shared BRAIN-OS P2/E004 pipeline.
 * The analyser supplies evidence candidates, never automatic truth approval.
 */
export function buildLanguageAcquisitionRecords({ entries, source, recordedAt, language, analyse }) {
  const languageTag = canonicalLanguage(language);
  if (!Array.isArray(entries) || entries.length === 0) throw new TypeError("entries must be a non-empty array");
  if (typeof analyse !== "function") throw new TypeError("a language analyser function is required");
  if (!source || !nonEmpty(source.sourceId) || !nonEmpty(source.sourceType) ||
      !nonEmpty(source.licence) || !nonEmpty(source.register)) {
    throw new TypeError("a registered source descriptor is required");
  }
  if (!nonEmpty(recordedAt) || !Number.isFinite(Date.parse(recordedAt))) {
    throw new TypeError("recordedAt must be an explicit ISO timestamp");
  }
  if (source.languages && !source.languages.map(canonicalLanguage).includes(languageTag)) {
    throw new TypeError(`source must allow ${languageTag}`);
  }

  const records = [];
  const diagnostics = [];
  const locators = new Set();

  for (const [entryIndex, entry] of entries.entries()) {
    if (!entry || !nonEmpty(entry.text) || !nonEmpty(entry.locator)) {
      throw new TypeError(`entries[${entryIndex}] requires text and a stable locator`);
    }
    const entryRecordedAt = entry.recordedAt ?? recordedAt;
    if (!nonEmpty(entryRecordedAt) || !Number.isFinite(Date.parse(entryRecordedAt))) {
      throw new TypeError(`entries[${entryIndex}].recordedAt must be an ISO timestamp`);
    }
    if (locators.has(entry.locator)) throw new Error(`duplicate source locator: ${entry.locator}`);
    locators.add(entry.locator);

    const normalizedText = entry.text.normalize("NFC");
    const analysis = analyse(normalizedText);
    if (!analysis || !Array.isArray(analysis.tokens)) {
      throw new TypeError("language analyser must return a tokens array");
    }
    let cursor = 0;
    const unknownTokens = [];
    let acquiredCount = 0;

    for (const token of analysis.tokens) {
      if (!token || !nonEmpty(token.surface)) {
        diagnostics.push({ locator: entry.locator, status: "unresolved", reason: "analyser returned an invalid token" });
        continue;
      }
      const hasEvidenceLocator = nonEmpty(token.evidenceLocator);
      const hasRowLocator = Number.isInteger(token.sourceLine) && token.sourceLine > 0 &&
        nonEmpty(token.tokenId ?? token.id);
      const span = hasEvidenceLocator
        ? { evidenceLocator: token.evidenceLocator }
        : hasRowLocator
          ? { sourceLine: token.sourceLine, tokenId: token.tokenId ?? token.id }
          : codePointSpan(normalizedText, token.surface, cursor);
      if (!span) {
        diagnostics.push({ locator: entry.locator, token: token.surface, status: "unresolved", reason: "source span could not be located" });
        continue;
      }
      if (!hasRowLocator && !hasEvidenceLocator) cursor = span.next;
      const spanRef = hasEvidenceLocator
        ? "locator:" + encodeURIComponent(span.evidenceLocator)
        : hasRowLocator
          ? "line:" + span.sourceLine + ":token:" + encodeURIComponent(span.tokenId)
          : "codepoints:" + span.start + "-" + span.end;
      const evidenceRef = source.sourceId + "#" + entry.locator + ":" + spanRef;
      const identity = contentFingerprint({
        recordSchemaVersion: 2, language: languageTag, sourceId: source.sourceId, locator: entry.locator,
        position: token.position ?? records.length + 1, surface: token.surface
      }).slice(0, 20);
      const suppliedClaims = Array.isArray(token.claims) && token.claims.length > 0
        ? token.claims
        : token.category !== "unknown" && nonEmpty(token.english)
          ? [
              { type: "lexical-category", value: token.category, confidence: 0.8 },
              { type: "gloss", value: token.english, confidence: 0.6 }
            ]
          : [];
      if (suppliedClaims.length === 0) {
        unknownTokens.push(token.surface);
        diagnostics.push({
          locator: entry.locator, token: token.surface, status: "unresolved",
          reason: token.category === "unknown" ? "unknown token" : "no evidence claims supplied",
          span: hasEvidenceLocator ? { locator: span.evidenceLocator } : hasRowLocator
            ? { sourceLine: span.sourceLine, tokenId: span.tokenId }
            : { start: span.start, end: span.end }
        });
        continue;
      }
      const claims = suppliedClaims.map((claim, claimIndex) => {
        if (!claim || !nonEmpty(claim.type) || claim.value === undefined ||
            (typeof claim.value === "function" || typeof claim.value === "symbol")) {
          throw new TypeError("analyser claims require a type and a serializable value");
        }
        return {
          claimId: claim.claimId ?? ("claim:" + identity + ":" + claimIndex),
          type: claim.type,
          value: claim.value,
          confidence: claim.confidence ?? 0.6,
          evidenceRefs: [evidenceRef]
        };
      });
            records.push({
        schemaVersion: 1,
        recordId: `${languageTag}:acquired:${identity}`,
        language: languageTag,
        unitType: "lexeme",
        register: source.register,
        surface: token.surface,
        normalised: token.surface.normalize("NFC"),
        lemma: token.lemma ?? token.surface,
        claims,
        provenance: {
          sourceId: source.sourceId, sourceType: source.sourceType, locator: entry.locator,
          licence: source.licence,
          recordedAt: entryRecordedAt,
          sourceRevision: entry.sourceRevision ?? source.sourceRevision ?? null,
          snapshotSha256: entry.snapshotSha256 ?? source.snapshotSha256 ?? null,
          licenceEvidenceUri: source.licenceEvidenceUri ?? null,
          licenceEvidenceId: source.licenceEvidenceId ?? null,
          licenceEvidenceVerifiedAt: source.licenceEvidenceVerifiedAt ?? null,
          shareAlikeRequired: source.shareAlikeRequired ?? false,
          attribution: token.attribution ?? entry.attribution ?? source.attribution ?? null
        },
        reviewStatus: "candidate",
        sourceSpan: hasEvidenceLocator
          ? token.sourceSpan ?? { unit: "source-locator", locator: span.evidenceLocator }
          : hasRowLocator
            ? { unit: "conllu-row", line: span.sourceLine, tokenId: span.tokenId }
            : { unit: "unicode-codepoint", start: span.start, end: span.end }
      });
      acquiredCount += 1;
    }

    diagnostics.push({
      locator: entry.locator, status: "analysed", language: languageTag,
      engine: analysis.engine ?? "caller-supplied-analyser",
      tokenCount: analysis.tokens.length, acquiredCount, unknownTokens
    });
  }
  return { records, diagnostics };
}

export async function runLanguageAcquisition({
  entries, source, recordedAt, language, analyse, runId, sourceRegistry,
  repository, classificationStore, batchSize = 25
}) {
  if (!sourceRegistry || typeof sourceRegistry.register !== "function") {
    throw new TypeError("shared BRAIN-OS sourceRegistry is required");
  }
  sourceRegistry.register(source);
  const acquired = buildLanguageAcquisitionRecords({ entries, source, recordedAt, language, analyse });
  const pipeline = new BrainOsIngestionPipeline({
    sourceRegistry, repository, classificationStore, adaptRecord: toBrainOsKnowledgeRecords
  });
  const run = await pipeline.ingest({
    runId, sourceId: source.sourceId, records: acquired.records, batchSize
  });
  return { ...acquired, run };
}
