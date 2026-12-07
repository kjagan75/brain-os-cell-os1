import { createHash } from "node:crypto";

const TOKEN_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;
const ELIGIBLE_STATUSES = new Set(["observed", "inferred", "hypothesis", "validated"]);
const GENERATOR_VERSION = "brain-os:relation-candidate-generator:v1";

function tokens(value) {
  return new Set(String(value).normalize("NFKC").toLocaleLowerCase().match(TOKEN_PATTERN) ?? []);
}

function jaccard(left, right) {
  const union = new Set([...left, ...right]);
  if (!union.size) return 0;
  let intersection = 0;
  for (const value of left) if (right.has(value)) intersection += 1;
  return intersection / union.size;
}

function shared(left, right) {
  return [...left].filter(value => right.has(value)).sort((a, b) => a.localeCompare(b));
}

function stableId(from, to) {
  const digest = createHash("sha256").update([from, to].sort().join("\\0") + "|" + GENERATOR_VERSION).digest("hex");
  return "rel-candidate-" + digest.slice(0, 24);
}

function validateOptions({ minSharedTags, minSharedTokens, minScore, limit }) {
  if (!Number.isInteger(minSharedTags) || minSharedTags < 0 || minSharedTags > 100) {
    throw new Error("minSharedTags must be an integer from 0 to 100");
  }
  if (!Number.isInteger(minSharedTokens) || minSharedTokens < 0 || minSharedTokens > 100) {
    throw new Error("minSharedTokens must be an integer from 0 to 100");
  }
  if (minSharedTags === 0 && minSharedTokens === 0) {
    throw new Error("at least one similarity threshold must be positive");
  }
  if (typeof minScore !== "number" || !Number.isFinite(minScore) || minScore < 0 || minScore > 1) {
    throw new Error("minScore must be between 0 and 1");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error("limit must be an integer from 1 to 1000");
  }
}

/**
 * Produces deterministic, reviewable association candidates from lexical and
 * tag overlap. Candidates are always proposed, never automatically validated.
 * This is not semantic understanding or proof that two concepts are related.
 */
export class KnowledgeRelationCandidateGenerator {
  #classification;
  #clock;

  constructor({ classification, clock = () => new Date() } = {}) {
    if (!classification ||
        typeof classification.listRecords !== "function" ||
        typeof classification.listRelations !== "function") {
      throw new Error("classification must provide listRecords and listRelations");
    }
    if (typeof clock !== "function") throw new Error("clock must be a function");
    this.#classification = classification;
    this.#clock = clock;
  }

  discover(options = {}) {
    const {
      minSharedTags = 1,
      minSharedTokens = 2,
      minScore = 0.15,
      limit = 100
    } = options;
    validateOptions({ minSharedTags, minSharedTokens, minScore, limit });

    const records = this.#classification.listRecords()
      .filter(record => ELIGIBLE_STATUSES.has(record.status))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(record => ({
        record,
        tagSet: new Set(record.tags ?? []),
        tokenSet: tokens(record.content)
      }));
    const existing = new Set(this.#classification.listRelations()
      .filter(relation => relation.type === "associated_with")
      .map(relation => [relation.from, relation.to].sort().join("\\0")));

    const generatedAt = this.#clock();
    if (!(generatedAt instanceof Date) || !Number.isFinite(generatedAt.getTime())) {
      throw new Error("clock must return a valid Date");
    }
    const recordedAt = generatedAt.toISOString();
    const candidates = [];

    for (let i = 0; i < records.length; i += 1) {
      for (let j = i + 1; j < records.length; j += 1) {
        const left = records[i];
        const right = records[j];
        const pairKey = [left.record.id, right.record.id].join("\\0");
        if (existing.has(pairKey)) continue;

        const sharedTags = shared(left.tagSet, right.tagSet);
        const sharedTokens = shared(left.tokenSet, right.tokenSet);
        if (sharedTags.length < minSharedTags && sharedTokens.length < minSharedTokens) continue;

        const tagSimilarity = jaccard(left.tagSet, right.tagSet);
        const tokenSimilarity = jaccard(left.tokenSet, right.tokenSet);
        const score = Number((0.5 * tagSimilarity + 0.5 * tokenSimilarity).toFixed(6));
        if (score < minScore) continue;

        const confidence = Number(Math.min(0.79, 0.4 + score * 0.39).toFixed(6));
        const evidenceRefs = [...new Set([
          ...(left.record.evidenceRefs ?? []),
          ...(right.record.evidenceRefs ?? [])
        ])].sort((a, b) => a.localeCompare(b));

        candidates.push({
          id: stableId(left.record.id, right.record.id),
          from: left.record.id,
          to: right.record.id,
          type: "associated_with",
          status: "proposed",
          confidence,
          provenance: {
            sourceType: "system_inference",
            sourceRef: GENERATOR_VERSION,
            recordedAt
          },
          evidenceRefs,
          score,
          signals: {
            sharedTags,
            sharedTokens,
            tagSimilarity: Number(tagSimilarity.toFixed(6)),
            tokenSimilarity: Number(tokenSimilarity.toFixed(6))
          }
        });
      }
    }

    return candidates
      .sort((a, b) => b.score - a.score || a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
      .slice(0, limit);
  }
}

export const KNOWLEDGE_RELATION_CANDIDATE_GENERATOR_VERSION = GENERATOR_VERSION;
