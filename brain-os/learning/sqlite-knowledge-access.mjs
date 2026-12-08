import { KnowledgeClassification, normalizeKnowledgeRecord } from "../../e0042b/src/knowledge-classification.mjs";
import { AssociativeKnowledgeRetriever } from "../../e0042b/src/associative-retrieval.mjs";

const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const normalizeText = value => String(value).normalize("NFKC").trim().toLocaleLowerCase();
const stableJson = value => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);

function decodeContent(content) {
  try {
    const value = JSON.parse(content);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {}
  return { answer: content };
}

async function defaultOpenStore(filePath) {
  const { SqliteKnowledgeStore } = await import("../../e0041p/src/sqlite-knowledge-store.mjs");
  return new SqliteKnowledgeStore({ filePath }).open();
}

/**
 * Adapts the existing E004.1P store + E004.2B classification + P3 retriever
 * to the on-demand acquisition contract. No new database or search engine is
 * introduced. Tests may inject an openStore function.
 */
export function createSqliteBrainOsKnowledgeAccess({ filePath, openStore } = {}) {
  if (typeof openStore !== "function" && !nonEmpty(filePath)) {
    throw new TypeError("filePath or openStore is required");
  }
  const open = openStore ?? (() => defaultOpenStore(filePath));

  async function withStore(operation) {
    const store = await open();
    try {
      return await operation(store);
    } finally {
      await store.close();
    }
  }

  async function hydrate(store) {
    const rows = store.list();
    const classification = new KnowledgeClassification();
    const byId = new Map();

    for (const row of rows) {
      try {
        classification.addRecord({
          id: row.id,
          content: row.content,
          ...(row.metadata ?? {})
        });
        byId.set(row.id, row);
      } catch {
        // Ignore non-classified legacy records; they remain untouched in storage.
      }
    }

    for (const relation of (typeof store.listRelations === "function" ? store.listRelations() : [])) {
      try { classification.addRelation(relation); }
      catch { /* Preserve but do not traverse invalid/unhydratable legacy relations. */ }
    }
    return { rows, classification, byId };
  }

  return {
    async retrieveFromBrainOs({ query, taskContext = null } = {}) {
      if (!nonEmpty(query)) throw new TypeError("query is required");
      return withStore(async store => {
        const { rows, classification, byId } = await hydrate(store);
        const retriever = new AssociativeKnowledgeRetriever({ classification });
        const result = retriever.search(query, {
          limit: 8,
          minScore: 0.5,
          includeRelated: true,
          maxHops: 1,
          relationStatuses: ["validated", "proposed"]
        });

        const normalizedQuery = normalizeText(query);
        // Check exact identity across the complete store, not only P3 top-k.
        // Similar lexical overlap must never substitute a different input's answer.
        // Model hypotheses stay stored for review but are not sufficient answers.
        const exact = rows.find(row => {
          const payload = decodeContent(row.content);
          return byId.has(row.id) &&
            nonEmpty(payload.query) &&
            normalizeText(payload.query) === normalizedQuery &&
            stableJson(payload.taskContext ?? null) === stableJson(taskContext ?? null) &&
            nonEmpty(payload.answer) &&
            row.metadata?.status === "validated";
        });

        if (exact) {
          const row = exact;
          const payload = decodeContent(row.content);
          return {
            sufficient: true,
            answer: payload.answer,
            knowledgeRef: row.id,
            epistemicStatus: row.metadata.status,
            confidence: row.metadata.confidence,
            provenance: row.metadata.provenance,
            evidenceRefs: row.metadata.evidenceRefs ?? [],
            validationReview: row.metadata.validationReview ?? null
          };
        }

        // Independent translation inputs must not share retrieved examples:
        // overlapping Tamil phrases can cause an LLM to copy a neighbour's answer.
        const allowRelatedContext = taskContext?.allowRelatedContext !== false;
        const contextRecords = (allowRelatedContext ? [
          ...result.directMatches.map(match => ({ record: match.record, score: match.score, hop: 0 })),
          ...result.related.map(match => ({ record: match.record, score: null, hop: match.hop }))
        ] : []).slice(0, 8).map(match => {
          const row = byId.get(match.record.id);
          return {
            id: match.record.id,
            content: decodeContent(match.record.content),
            status: match.record.status,
            confidence: match.record.confidence,
            provenance: match.record.provenance,
            evidenceRefs: match.record.evidenceRefs,
            score: match.score,
            hop: match.hop
          };
        });

        return {
          sufficient: false,
          relevantContext: contextRecords.length ? JSON.stringify(contextRecords) : null,
          retrieval: {
            method: result.method,
            directMatches: result.counts.directMatches,
            related: result.counts.related,
            recordsScanned: rows.length
          }
        };
      });
    },

    async retainInBrainOs(candidate) {
      return withStore(async store => {
        const record = normalizeKnowledgeRecord(candidate);
        const taskContext = candidate.taskContext ?? null;
        const stored = await store.add({
          id: record.id,
          content: record.content,
          metadata: {
            kind: record.kind,
            status: record.status,
            confidence: record.confidence,
            tags: record.tags,
            provenance: record.provenance,
            evidenceRefs: record.evidenceRefs,
            validationReview: candidate.validationReview ?? null,
            taskContext
          }
        });
        return {
          stored: true,
          knowledgeRef: stored.id,
          epistemicStatus: stored.metadata.status,
          store: "E004.1P"
        };
      });
    }
  };
}
