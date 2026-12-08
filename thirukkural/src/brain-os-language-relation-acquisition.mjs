import { contentFingerprint } from "../../brain-os/learning/ingestion.mjs";

const RELATION_TYPES = new Set([
  "supports", "contradicts", "derived_from", "part_of", "instance_of",
  "causes", "precedes", "associated_with", "requires", "achieves", "translates_to"
]);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const validConfidence = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function canonicalLanguage(value) {
  if (!nonEmpty(value)) throw new TypeError("language must be a BCP-47 language tag");
  try { return Intl.getCanonicalLocales(value)[0]; }
  catch { throw new TypeError("language must be a valid BCP-47 language tag"); }
}

function normaliseEvidenceRefs(value) {
  if (!Array.isArray(value) || value.length === 0 || value.some(item => !nonEmpty(item))) {
    throw new TypeError("relationship candidates require one or more evidence references");
  }
  const refs = value.map(item => item.trim()).sort();
  if (new Set(refs).size !== refs.length) throw new TypeError("evidence references must be unique");
  return refs;
}

/**
 * Turn analyser-supplied semantic links into proposed E004 relationships.
 * This module creates no graph store: callers persist into the existing shared
 * BRAIN-OS knowledge store, where endpoint integrity and relation rules apply.
 */
export function buildLanguageRelationCandidates({ language, source, recordedAt, relationships }) {
  const languageTag = canonicalLanguage(language);
  if (!isObject(source) || !nonEmpty(source.sourceId) || !nonEmpty(source.sourceType) ||
      !nonEmpty(source.licence) || !nonEmpty(source.register)) {
    throw new TypeError("a registered source descriptor is required");
  }
  if (!nonEmpty(recordedAt) || !Number.isFinite(Date.parse(recordedAt)) ||
      !/^\d{4}-\d{2}-\d{2}T/.test(recordedAt)) {
    throw new TypeError("recordedAt must be an explicit ISO timestamp");
  }
  if (!Array.isArray(relationships)) throw new TypeError("relationships must be an array");

  const candidates = [];
  const diagnostics = [];
  const ids = new Set();
  for (const [index, item] of relationships.entries()) {
    if (!isObject(item) || !nonEmpty(item.from) || !nonEmpty(item.to) || !nonEmpty(item.locator)) {
      diagnostics.push({ index, status: "unresolved", reason: "from, to and stable locator are required" });
      continue;
    }
    if (item.from.trim() === item.to.trim()) {
      diagnostics.push({ index, status: "unresolved", reason: "self-relations are not allowed" });
      continue;
    }
    if (!RELATION_TYPES.has(item.type)) {
      diagnostics.push({ index, status: "unresolved", reason: "unsupported relationship type" });
      continue;
    }
    if (!validConfidence(item.confidence)) {
      diagnostics.push({ index, status: "unresolved", reason: "explicit confidence in [0,1] is required" });
      continue;
    }
    let evidenceRefs;
    try { evidenceRefs = normaliseEvidenceRefs(item.evidenceRefs); }
    catch (error) {
      diagnostics.push({ index, status: "unresolved", reason: error.message });
      continue;
    }
    const identity = contentFingerprint({
      language: languageTag, sourceId: source.sourceId, locator: item.locator,
      from: item.from.trim(), to: item.to.trim(), type: item.type,
      confidence: item.confidence, evidenceRefs
    });
    const id = `language-relation:${identity.slice(0, 32)}`;
    if (ids.has(id)) {
      diagnostics.push({ index, status: "unresolved", reason: "duplicate relationship candidate" });
      continue;
    }
    ids.add(id);
    candidates.push({
      id, from: item.from.trim(), to: item.to.trim(), type: item.type,
      status: "proposed", confidence: item.confidence,
      provenance: {
        sourceType: "imported_knowledge",
        sourceRef: `${source.sourceId}#${item.locator.trim()}`,
        recordedAt: new Date(recordedAt).toISOString()
      },
      evidenceRefs
    });
  }
  return { language: languageTag, candidates, diagnostics };
}

function getEndpoint(store, id) {
  if (typeof store.get === "function") return store.get(id);
  if (typeof store.getRecord === "function") return store.getRecord(id);
  throw new TypeError("shared knowledge store must expose get or getRecord");
}

function sameRelation(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Persist proposed links through the existing E004 relation API.
 * Missing endpoints and invalid candidates remain diagnostics; no relation is
 * silently promoted to validated.
 */
export async function runLanguageRelationAcquisition({
  language, source, recordedAt, relationships, sourceRegistry, knowledgeStore
}) {
  if (!sourceRegistry || typeof sourceRegistry.register !== "function" ||
      typeof sourceRegistry.get !== "function") {
    throw new TypeError("shared BRAIN-OS sourceRegistry is required");
  }
  if (!knowledgeStore || typeof knowledgeStore.addRelation !== "function" ||
      typeof knowledgeStore.getRelation !== "function") {
    throw new TypeError("shared E004 knowledgeStore.addRelation and getRelation are required");
  }
  sourceRegistry.register(source);
  const registered = sourceRegistry.get(source.sourceId);
  const acquired = buildLanguageRelationCandidates({ language, source: registered, recordedAt, relationships });
  const diagnostics = [...acquired.diagnostics];
  let accepted = 0;
  let duplicates = 0;

  for (const candidate of acquired.candidates) {
    const [from, to] = await Promise.all([
      getEndpoint(knowledgeStore, candidate.from),
      getEndpoint(knowledgeStore, candidate.to)
    ]);
    if (!from || !to) {
      diagnostics.push({
        relationId: candidate.id, status: "unresolved",
        reason: "one or both knowledge endpoints do not exist"
      });
      continue;
    }
    const existing = await knowledgeStore.getRelation(candidate.id);
    if (existing) {
      if (!sameRelation(existing, candidate)) throw new Error(`relation ID conflict: ${candidate.id}`);
      duplicates += 1;
      continue;
    }
    await knowledgeStore.addRelation(candidate);
    accepted += 1;
  }
  return {
    language: acquired.language, accepted, duplicates, diagnostics,
    relations: acquired.candidates
  };
}
