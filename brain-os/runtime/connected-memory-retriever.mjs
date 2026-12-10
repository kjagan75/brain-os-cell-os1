import { AssociativeKnowledgeRetriever } from "../../e0042b/src/associative-retrieval.mjs";

const MAX_SCAN = 10000;
const MAX_HOPS = 5;

function decodeRecord(row) {
  const metadata = row?.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error("persisted knowledge metadata must be an object");
  }
  return {
    id: row.id,
    content: row.content,
    kind: metadata.kind,
    status: metadata.status,
    confidence: metadata.confidence,
    tags: metadata.tags ?? [],
    provenance: metadata.provenance,
    evidenceRefs: metadata.evidenceRefs ?? []
  };
}

/**
 * Connect the shared E004.1P SQLite store to E004.2B associative retrieval.
 * Episodic (event/observation), semantic (concept/rule/entity) and procedural
 * (skill/procedure) records remain ordinary classified knowledge records.
 *
 * Relation traversal is bounded and deterministic. Only validated relations
 * are followed by default; callers may explicitly include proposed relations.
 */
export function createConnectedMemoryRetriever({
  store,
  maxScan = 10000,
  maxHops = 1,
  relationStatuses = ["validated"],
  minScore = 0.5
} = {}) {
  if (!store || typeof store.list !== "function" ||
      typeof store.listRelations !== "function" ||
      typeof store.getRelationsFor !== "function") {
    throw new TypeError("an open shared SQLite knowledge store with relation APIs is required");
  }
  if (!Number.isInteger(maxScan) || maxScan < 1 || maxScan > MAX_SCAN) {
    throw new RangeError("maxScan must be an integer from 1 to " + MAX_SCAN);
  }
  if (!Number.isInteger(maxHops) || maxHops < 0 || maxHops > MAX_HOPS) {
    throw new RangeError("maxHops must be an integer from 0 to " + MAX_HOPS);
  }
  if (!Array.isArray(relationStatuses) ||
      relationStatuses.some(status => !["validated", "proposed"].includes(status))) {
    throw new TypeError("relationStatuses may contain only validated or proposed");
  }

  return async function retrieveConnectedMemory(query) {
    if (!query || typeof query !== "object") throw new TypeError("retrieval query is required");
    const queryText = [query.goal, ...(query.successCriteria ?? [])]
      .filter(value => typeof value === "string" && value.trim()).join(" ");
    if (!queryText) throw new Error("retrieval query must contain a goal or success criteria");

    const rows = store.list({ limit: maxScan });
    const records = rows.map(decodeRecord);
    const byId = new Map(records.map(record => [record.id, record]));
    const classification = {
      listRecords: () => records.map(record => structuredClone(record)),
      listRelations: () => store.listRelations(),
      getRelationsFor: id => store.getRelationsFor(id),
      getRecord: id => byId.has(id) ? structuredClone(byId.get(id)) : null
    };
    const retriever = new AssociativeKnowledgeRetriever({ classification });
    const result = retriever.search(queryText, {
      limit: Math.min(maxScan, 100),
      minScore,
      maxHops,
      relationStatuses,
      includeRelated: maxHops > 0
    });

    const direct = result.directMatches.map(item => ({
      ...item.record,
      retrievalTrace: {
        source: "direct",
        score: item.score,
        matchedContentTokens: item.matchedContentTokens,
        matchedTagTokens: item.matchedTagTokens,
        path: []
      }
    }));
    const related = result.related.map(item => ({
      ...item.record,
      retrievalTrace: {
        source: "associated",
        hop: item.hop,
        score: 0,
        matchedContentTokens: [],
        matchedTagTokens: [],
        path: item.path
      }
    }));

    const seen = new Set(direct.map(record => record.id));
    return [...direct, ...related.filter(record => !seen.has(record.id))];
  };
}
