const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "how",
  "in", "into", "is", "it", "of", "on", "or", "that", "the", "this", "to",
  "what", "when", "where", "which", "with"
]);

function tokens(value) {
  return new Set(String(value ?? "").toLocaleLowerCase("en")
    .match(/[\p{L}\p{N}]+/gu)?.filter(token => token.length > 1 && !STOP_WORDS.has(token)) ?? []);
}

function decodeKnowledge(row) {
  const metadata = row.metadata;
  if (!metadata || typeof metadata !== "object") return null;
  const record = {
    id: row.id,
    content: row.content,
    kind: metadata.kind,
    status: metadata.status,
    confidence: metadata.confidence,
    tags: metadata.tags,
    provenance: metadata.provenance,
    evidenceRefs: metadata.evidenceRefs
  };
  return record;
}

/**
 * Deterministic lexical retrieval over the shared E004.1P SQLite store.
 * It reads existing shared knowledge rows; it does not create a private memory store.
 * Semantic retrieval and relation-aware spreading activation remain later work.
 */
export function createSqliteKnowledgeRetriever({ store, maxScan = 10000 } = {}) {
  if (!store || typeof store.list !== "function") throw new TypeError("an open SQLite knowledge store is required");
  if (!Number.isInteger(maxScan) || maxScan < 1 || maxScan > 10000) {
    throw new RangeError("maxScan must be an integer from 1 to 10000");
  }

  return async function retrieveKnowledge(query) {
    if (!query || typeof query !== "object") throw new TypeError("retrieval query is required");
    const queryTokens = tokens([query.goal, ...(query.successCriteria ?? [])].join(" "));
    const rows = store.list({ limit: maxScan });
    const candidates = rows.map(row => {
      const record = decodeKnowledge(row);
      if (!record) return null;
      const searchable = tokens([record.content, ...(record.tags ?? [])].join(" "));
      const overlap = [...queryTokens].filter(token => searchable.has(token)).length;
      return { record, overlap };
    }).filter(Boolean);

    return candidates.sort((a, b) =>
      b.overlap - a.overlap ||
      Number(b.record.status === "validated") - Number(a.record.status === "validated") ||
      b.record.confidence - a.record.confidence ||
      a.record.id.localeCompare(b.record.id)
    ).map(item => item.record);
  };
}
