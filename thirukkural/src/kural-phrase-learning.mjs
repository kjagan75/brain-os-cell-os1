import { normaliseLanguageRecord } from "./language-learning-record.mjs";
import { toBrainOsKnowledgeRecords } from "./brain-os-knowledge-adapter.mjs";
import { KURAL_PHRASE_ANNOTATIONS } from "../fixtures/kural-phrase-annotations.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

/**
 * Convert provisional Kural phrase annotations into the canonical shared
 * BRAIN-OS language-record envelope and E004.2B knowledge classification.
 *
 * This deliberately does not write to a private language store or auto-approve
 * any gloss. Callers must pass the resulting candidates through the existing
 * shared P2 ingestion/source registry before persistence.
 */
export function buildKuralPhraseLearningRecords({ recordedAt } = {}) {
  if (!nonEmpty(recordedAt) || !Number.isFinite(Date.parse(recordedAt)) ||
      !/^\d{4}-\d{2}-\d{2}T/.test(recordedAt)) {
    throw new TypeError("recordedAt must be an explicit ISO-8601 timestamp");
  }

  const records = [];
  for (const kural of KURAL_PHRASE_ANNOTATIONS.kurals) {
    for (const [index, phrase] of kural.phrases.entries()) {
      const locator = `kural-${kural.number}#phrase-${index + 1}`;
      const evidenceRefs = [
        `cict-1982#kural-${kural.number}`,
        `pope-1886#kural-${kural.number}`,
        `drew-lazarus#kural-${kural.number}`
      ];
      const claims = phrase.glosses.map((gloss, glossIndex) => ({
        claimId: `k${kural.number}-p${index + 1}-gloss-${glossIndex + 1}`,
        type: "gloss-candidate",
        value: gloss,
        confidence: 0.35,
        evidenceRefs
      }));
      claims.push({
        claimId: `k${kural.number}-p${index + 1}-role`,
        type: "grammatical-semantic-role-candidate",
        value: phrase.role,
        confidence: 0.25,
        evidenceRefs: [`cict-1982#kural-${kural.number}`]
      });

      records.push(normaliseLanguageRecord({
        schemaVersion: 1,
        recordId: `ta:classical:kural-${kural.number}:phrase-${index + 1}`,
        language: "ta",
        unitType: "phrase",
        register: "classical",
        surface: phrase.tamil,
        normalised: phrase.tamil.normalize("NFC"),
        claims,
        provenance: {
          sourceId: "kural-reference-annotation-v1",
          sourceType: "curated_annotation_candidate",
          locator,
          licence: "reference-attribution-required; candidate annotation pending review",
          recordedAt
        },
        reviewStatus: "candidate"
      }));
    }
  }
  return records;
}

/** Adapt the same records to E004.2B; every claim remains a hypothesis. */
export function buildKuralPhraseKnowledgeCandidates(options) {
  return buildKuralPhraseLearningRecords(options).flatMap(toBrainOsKnowledgeRecords);
}
