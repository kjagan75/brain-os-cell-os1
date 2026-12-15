const TOKEN_PATTERN = /[\\p{L}\\p{M}\\p{N}]+/gu;
const ELIGIBLE_STATUSES = new Set(["observed", "inferred", "hypothesis", "validated"]);
const EXCLUDED_STATUSES = new Set(["refuted", "superseded"]);

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function normalizeMatchText(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase("en").replace(/\\s+/gu, " ").trim();
}

function tokenize(value) {
  return [...new Set(normalizeMatchText(value).match(TOKEN_PATTERN) ?? [])];
}

function assertSemanticRepresentation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("NLCI-003 semantic representation is required");
  }
  if (value.schemaVersion !== 1 || value.capability !== "NLCI-003") {
    throw new Error("unsupported semantic representation contract");
  }
  if (typeof value.sourceRecordId !== "string" || !value.sourceRecordId.trim()) {
    throw new Error("semantic sourceRecordId is required");
  }
  if (typeof value.sourceTextSha256 !== "string" || !/^[a-f0-9]{64}$/u.test(value.sourceTextSha256)) {
    throw new Error("semantic sourceTextSha256 must be a SHA-256 hex digest");
  }
  if (value.offsetUnit !== "utf16_code_units" || !Array.isArray(value.sentences)) {
    throw new Error("semantic representation sentence spans are invalid");
  }
  for (const sentence of value.sentences) {
    if (!sentence || !Number.isInteger(sentence.index) || !Array.isArray(sentence.clauses)) {
      throw new Error("semantic sentence structure is invalid");
    }
    for (const clause of sentence.clauses) {
      if (!clause || typeof clause.clauseId !== "string" || !Array.isArray(clause.mentions ?? [])) {
        throw new Error("semantic clause structure is invalid");
      }
      for (const mention of clause.mentions ?? []) {
        if (!mention || typeof mention.id !== "string" || typeof mention.text !== "string" ||
            !Number.isInteger(mention.start) || !Number.isInteger(mention.end) ||
            mention.start < 0 || mention.end <= mention.start || mention.end - mention.start < mention.text.length) {
          throw new Error("semantic mention span is invalid");
        }
      }
    }
  }
}

function normalizeKnowledgeRecords(knowledgeSource) {
  if (!knowledgeSource || typeof knowledgeSource.listRecords !== "function") {
    throw new TypeError("knowledgeSource must expose read-only listRecords()");
  }
  const records = knowledgeSource.listRecords();
  if (!Array.isArray(records)) throw new Error("knowledgeSource.listRecords() must return an array");
  const ids = new Set();
  return records.map(record => {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
        typeof record.id !== "string" || !record.id.trim() ||
        typeof record.content !== "string" || !record.content.trim() ||
        typeof record.kind !== "string" ||
        ![...ELIGIBLE_STATUSES, ...EXCLUDED_STATUSES].some(status => status === record.status) ||
        !record.provenance || typeof record.provenance.sourceType !== "string" ||
        typeof record.provenance.sourceRef !== "string" ||
        typeof record.provenance.recordedAt !== "string" ||
        !Array.isArray(record.tags) || !Array.isArray(record.evidenceRefs)) {
      throw new Error("knowledge source contains a malformed E004.2B record");
    }
    if (ids.has(record.id)) throw new Error("knowledge source contains duplicate record IDs");
    ids.add(record.id);
    return {
      id: record.id,
      content: record.content,
      kind: record.kind,
      status: record.status,
      tags: [...record.tags],
      provenance: structuredClone(record.provenance),
      evidenceRefs: [...record.evidenceRefs]
    };
  });
}

function containsSequence(haystack, needle) {
  if (!needle.length || needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    if (needle.every((token, offset) => haystack[i + offset] === token)) return true;
  }
  return false;
}

function scoreRecord(mentionTokens, record) {
  const contentTokens = tokenize(record.content);
  const tagTokens = record.tags.flatMap(tokenize);
  const searchableTokens = [...new Set([...contentTokens, ...tagTokens])];
  const matchedTokens = mentionTokens.filter(token => searchableTokens.includes(token));
  if (!matchedTokens.length) return null;
  const exactContentPhrase = containsSequence(contentTokens, mentionTokens);
  const exactTagPhrase = record.tags.some(tag => containsSequence(tokenize(tag), mentionTokens));
  const exactPhrase = exactContentPhrase || exactTagPhrase;
  return {
    score: exactPhrase ? 1 : matchedTokens.length / mentionTokens.length,
    matchMethod: exactPhrase ? "exact_token_phrase" : "mention_token_coverage",
    matchedTokens,
    unmatchedTokens: mentionTokens.filter(token => !matchedTokens.includes(token))
  };
}

function assertOptions(options) {
  const minScore = options.minScore ?? 0.5;
  const limit = options.limit ?? 5;
  if (typeof minScore !== "number" || !Number.isFinite(minScore) || minScore <= 0 || minScore > 1) {
    throw new RangeError("minScore must be greater than 0 and at most 1");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    throw new RangeError("limit must be an integer from 1 to 20");
  }
  return { minScore, limit };
}

function groundMention(mention, records, options) {
  const base = {
    mentionId: mention.id,
    kind: mention.kind,
    role: mention.role ?? null,
    text: mention.text,
    start: mention.start,
    end: mention.end
  };
  if (mention.kind === "pronoun_referent" || mention.resolution === "unresolved") {
    return {
      ...base,
      status: "not_attempted_unresolved_pronoun",
      reason: "pronoun_reference_unresolved_in_NLCI-003",
      candidates: []
    };
  }

  const mentionTokens = tokenize(mention.text);
  if (!mentionTokens.length) {
    return { ...base, status: "unmatched", reason: "mention_has_no_searchable_tokens", candidates: [] };
  }

  const candidates = records
    .filter(record => ELIGIBLE_STATUSES.has(record.status))
    .map(record => {
      const match = scoreRecord(mentionTokens, record);
      return match && match.score >= options.minScore ? { record, ...match } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id))
    .slice(0, options.limit);

  if (!candidates.length) {
    return { ...base, status: "unmatched", reason: "no_eligible_lexical_match", candidates: [] };
  }

  const topScore = candidates[0].score;
  const topTies = candidates.filter(candidate => candidate.score === topScore);
  return {
    ...base,
    status: topTies.length > 1 ? "ambiguous_match" : "candidate_match",
    reason: topTies.length > 1 ? "equal_top_heuristic_scores" : "single_top_lexical_candidate",
    candidates: candidates.map(({ record, score, matchMethod, matchedTokens, unmatchedTokens }) => ({
      knowledgeId: record.id,
      content: record.content,
      kind: record.kind,
      epistemicStatus: record.status,
      heuristicScore: score,
      scoreMeaning: "lexical_match_signal_not_probability_or_identity_confidence",
      matchMethod,
      matchedTokens,
      unmatchedTokens,
      provenance: record.provenance,
      evidenceRefs: record.evidenceRefs
    }))
  };
}

/**
 * Emit reviewable lexical grounding candidates without changing the knowledge source.
 * Scores are lexical signals only; this function never establishes entity identity.
 */
export function groundEnglishSemantics(semanticRepresentation, knowledgeSource, options = {}) {
  assertSemanticRepresentation(semanticRepresentation);
  const normalizedOptions = assertOptions(options);
  const records = normalizeKnowledgeRecords(knowledgeSource);
  const sentences = semanticRepresentation.sentences.map(sentence => ({
    index: sentence.index,
    clauses: sentence.clauses.map(clause => ({
      clauseId: clause.clauseId,
      start: clause.start,
      end: clause.end,
      mentions: (clause.mentions ?? []).map(mention => groundMention(mention, records, normalizedOptions))
    }))
  }));
  return deepFreeze({
    schemaVersion: 1,
    capability: "NLCI-004",
    sourceCapability: "NLCI-003",
    sourceRecordId: semanticRepresentation.sourceRecordId,
    sourceTextSha256: semanticRepresentation.sourceTextSha256,
    offsetUnit: "utf16_code_units",
    method: "deterministic_unicode_lexical_grounding_candidates",
    policy: {
      minScore: normalizedOptions.minScore,
      limitPerMention: normalizedOptions.limit,
      scoreMeaning: "lexical_match_signal_not_probability_or_identity_confidence",
      excludedKnowledgeStatuses: ["refuted", "superseded"],
      writesKnowledge: false,
      resolvesIdentity: false
    },
    sentences
  });
}
