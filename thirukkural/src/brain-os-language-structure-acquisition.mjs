import { contentFingerprint, BrainOsIngestionPipeline } from "../../brain-os/learning/ingestion.mjs";
import { toBrainOsKnowledgeRecords } from "./brain-os-knowledge-adapter.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const canonicalLanguage = value => {
  if (!nonEmpty(value)) throw new TypeError("language must be a BCP-47 language tag");
  try { return Intl.getCanonicalLocales(value)[0]; }
  catch { throw new TypeError("language must be a valid BCP-47 language tag"); }
};
const isPlainObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const validConfidence = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

function codePointSpan(text, token, fromIndex = 0) {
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

function sourceEvidence(source, locator, span) {
  return `${source.sourceId}#${locator}:codepoints:${span.start}-${span.end}`;
}

function makeRecord({ language, source, recordedAt, locator, unitType, surface, lemma, claimType, claimValue, confidence, span, identity }) {
  const evidenceRef = sourceEvidence(source, locator, span);
  return {
    schemaVersion: 1,
    recordId: `${language}:structure:${identity}`,
    language,
    unitType,
    register: source.register,
    surface,
    normalised: surface.normalize("NFC"),
    ...(nonEmpty(lemma) ? { lemma } : {}),
    claims: [{
      claimId: `claim:${identity}:${claimType}`,
      type: claimType,
      value: claimValue,
      confidence,
      evidenceRefs: [evidenceRef]
    }],
    provenance: {
      sourceId: source.sourceId,
      sourceType: source.sourceType,
      locator,
      licence: source.licence,
      recordedAt
    },
    reviewStatus: "candidate",
    sourceSpan: { start: span.start, end: span.end }
  };
}

/**
 * Acquire morphology and grammar hypotheses from any language analyser.
 * The analyser supplies candidate structures; BRAIN-OS assigns no truth status.
 * All records flow through the existing shared P2 ingestion and E004.2B adapter.
 */
export function buildLanguageStructureRecords({ entries, source, recordedAt, language, analyse }) {
  const languageTag = canonicalLanguage(language);
  if (!Array.isArray(entries) || entries.length === 0) throw new TypeError("entries must be a non-empty array");
  if (typeof analyse !== "function") throw new TypeError("a language analyser function is required");
  if (!source || !nonEmpty(source.sourceId) || !nonEmpty(source.sourceType) ||
      !nonEmpty(source.licence) || !nonEmpty(source.register)) {
    throw new TypeError("a registered source descriptor is required");
  }
  if (!nonEmpty(recordedAt) || !Number.isFinite(Date.parse(recordedAt)) || !/^\\d{4}-\\d{2}-\\d{2}T/.test(recordedAt)) {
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
    if (locators.has(entry.locator)) throw new Error(`duplicate source locator: ${entry.locator}`);
    locators.add(entry.locator);

    const text = entry.text.normalize("NFC");
    const analysis = analyse(text);
    if (!analysis || !Array.isArray(analysis.tokens)) throw new TypeError("language analyser must return a tokens array");
    let cursor = 0;
    let morphologyCount = 0;
    let grammarCount = 0;

    for (const [tokenIndex, token] of analysis.tokens.entries()) {
      if (!token || !nonEmpty(token.surface)) {
        diagnostics.push({ locator: entry.locator, status: "unresolved", reason: "invalid token from analyser" });
        continue;
      }
      const span = codePointSpan(text, token.surface, cursor);
      if (!span) {
        diagnostics.push({ locator: entry.locator, token: token.surface, status: "unresolved", reason: "token span not found" });
        continue;
      }
      cursor = span.next;
      const morphology = token.morphology;
      if (morphology !== undefined) {
        if (!isPlainObject(morphology) || !nonEmpty(morphology.kind) || !validConfidence(morphology.confidence)) {
          diagnostics.push({ locator: entry.locator, token: token.surface, status: "unresolved", reason: "morphology requires kind and explicit confidence in [0,1]" });
        } else {
          const identity = contentFingerprint({
            language: languageTag, sourceId: source.sourceId, locator: entry.locator,
            tokenIndex, surface: token.surface, morphology
          }).slice(0, 20);
          records.push(makeRecord({
            language: languageTag, source, recordedAt, locator: entry.locator,
            unitType: "lexeme", surface: token.surface, lemma: morphology.lemma,
            claimType: "morphology", claimValue: structuredClone(morphology),
            confidence: morphology.confidence, span, identity
          }));
          morphologyCount += 1;
        }
      }
    }

    if (analysis.grammarRules !== undefined && !Array.isArray(analysis.grammarRules)) {
      throw new TypeError("language analyser grammarRules must be an array when supplied");
    }
    const sentenceSpan = { start: 0, end: Array.from(text).length };
    for (const [ruleIndex, rule] of (analysis.grammarRules ?? []).entries()) {
      if (!isPlainObject(rule) || !nonEmpty(rule.ruleId) ||
          (!nonEmpty(rule.description) && !nonEmpty(rule.pattern)) ||
          !validConfidence(rule.confidence)) {
        diagnostics.push({ locator: entry.locator, ruleIndex, status: "unresolved", reason: "grammar rule requires ruleId, description or pattern, and explicit confidence in [0,1]" });
        continue;
      }
      const identity = contentFingerprint({
        language: languageTag, sourceId: source.sourceId, locator: entry.locator,
        ruleIndex, rule
      }).slice(0, 20);
      records.push(makeRecord({
        language: languageTag, source, recordedAt, locator: entry.locator,
        unitType: "grammar-rule", surface: text, lemma: rule.ruleId,
        claimType: "grammar-rule", claimValue: structuredClone(rule),
        confidence: rule.confidence, span: sentenceSpan, identity
      }));
      grammarCount += 1;
    }

    diagnostics.push({
      locator: entry.locator, status: "analysed", language: languageTag,
      morphologyCount, grammarRuleCount: grammarCount,
      engine: analysis.engine ?? "caller-supplied-analyser"
    });
  }
  return { records, diagnostics };
}

export async function runLanguageStructureAcquisition({
  entries, source, recordedAt, language, analyse, runId, sourceRegistry,
  repository, classificationStore, batchSize = 25
}) {
  if (!sourceRegistry || typeof sourceRegistry.register !== "function") {
    throw new TypeError("shared BRAIN-OS sourceRegistry is required");
  }
  sourceRegistry.register(source);
  const acquired = buildLanguageStructureRecords({ entries, source, recordedAt, language, analyse });
  const pipeline = new BrainOsIngestionPipeline({
    sourceRegistry, repository, classificationStore, adaptRecord: toBrainOsKnowledgeRecords
  });
  const run = await pipeline.ingest({
    runId, sourceId: source.sourceId, records: acquired.records, batchSize
  });
  return { ...acquired, run };
}
