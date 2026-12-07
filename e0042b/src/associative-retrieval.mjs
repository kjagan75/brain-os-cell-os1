const TOKEN_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;
const SYMMETRIC_RELATIONS = new Set(["associated_with", "contradicts"]);

function tokens(value) {
  return [...new Set((String(value).normalize("NFKC").toLocaleLowerCase().match(TOKEN_PATTERN) ?? []))];
}

function assertOptions({ limit, minScore, maxHops, relationStatuses }) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("limit must be an integer from 1 to 100");
  if (typeof minScore !== "number" || !Number.isFinite(minScore) || minScore < 0) throw new Error("minScore must be a non-negative finite number");
  if (!Number.isInteger(maxHops) || maxHops < 0 || maxHops > 5) throw new Error("maxHops must be an integer from 0 to 5");
  if (!Array.isArray(relationStatuses) || relationStatuses.some(status => !["proposed", "validated"].includes(status))) {
    throw new Error("relationStatuses may contain only proposed or validated");
  }
}

function scoreRecord(record, queryTokens) {
  const contentTokens = new Set(tokens(record.content));
  const tagTokens = new Set((record.tags ?? []).flatMap(tokens));
  const matchedContent = queryTokens.filter(token => contentTokens.has(token));
  const matchedTags = queryTokens.filter(token => tagTokens.has(token));
  const score = matchedContent.length + matchedTags.length * 0.5;
  return { score, matchedContent, matchedTags };
}

/**
 * Deterministic lexical retrieval plus explicit semantic-relation traversal.
 * This is not embedding search, natural-language understanding or inference.
 */
export class AssociativeKnowledgeRetriever {
  #classification;

  constructor({ classification } = {}) {
    if (!classification ||
        typeof classification.listRecords !== "function" ||
        typeof classification.listRelations !== "function" ||
        typeof classification.getRelationsFor !== "function" ||
        typeof classification.getRecord !== "function") {
      throw new Error("classification must provide listRecords, listRelations, getRelationsFor and getRecord");
    }
    this.#classification = classification;
  }

  search(query, options = {}) {
    if (typeof query !== "string" || !query.trim()) throw new Error("query must be a non-empty string");
    const {
      limit = 10,
      minScore = 0.5,
      includeRelated = true,
      maxHops = 1,
      relationStatuses = ["validated", "proposed"]
    } = options;
    assertOptions({ limit, minScore, maxHops, relationStatuses });
    if (typeof includeRelated !== "boolean") throw new Error("includeRelated must be boolean");

    const queryTokens = tokens(query);
    if (!queryTokens.length) throw new Error("query must contain at least one searchable token");

    const directMatches = this.#classification.listRecords()
      .map(record => ({ record, ...scoreRecord(record, queryTokens) }))
      .filter(item => item.score >= minScore)
      .sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id))
      .slice(0, limit);

    const related = [];
    if (includeRelated && maxHops > 0) {
      const visited = new Set(directMatches.map(item => item.record.id));
      let frontier = directMatches.map(item => ({ id: item.record.id, path: [], hop: 0 }));

      while (frontier.length && frontier[0].hop < maxHops) {
        const next = [];
        for (const current of frontier) {
          const edges = this.#classification.getRelationsFor(current.id)
            .filter(edge => relationStatuses.includes(edge.status))
            .sort((a, b) => a.id.localeCompare(b.id));
          for (const edge of edges) {
            const isForward = edge.from === current.id;
            if (!isForward && !SYMMETRIC_RELATIONS.has(edge.type)) continue;
            const targetId = isForward ? edge.to : edge.from;
            if (visited.has(targetId)) continue;
            const target = this.#classification.getRecord(targetId);
            if (!target) continue;
            visited.add(targetId);
            const path = [...current.path, {
              id: edge.id,
              from: edge.from,
              to: edge.to,
              type: edge.type,
              traversal: isForward ? "forward" : "reverse",
              status: edge.status,
              confidence: edge.confidence,
              evidenceRefs: [...edge.evidenceRefs],
              provenance: structuredClone(edge.provenance)
            }];
            related.push({ record: target, hop: current.hop + 1, path });
            next.push({ id: targetId, path, hop: current.hop + 1 });
          }
        }
        frontier = next;
      }
    }

    return {
      query,
      queryTokens,
      method: "deterministic-token-overlap-and-explicit-relation-traversal",
      directMatches: directMatches.map(item => ({
        record: item.record,
        score: item.score,
        matchedContentTokens: item.matchedContent,
        matchedTagTokens: item.matchedTags
      })),
      related: related.slice(0, limit),
      counts: { directMatches: directMatches.length, related: Math.min(related.length, limit) }
    };
  }
}
