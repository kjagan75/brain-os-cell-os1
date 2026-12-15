import { createHash } from "node:crypto";
import {
  normalizeKnowledgeRecord,
  normalizeKnowledgeRelation
} from "../../../e0042b/src/knowledge-classification.mjs";

const DEFAULT_PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 500;

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function assertPageSize(limit, maximum) {
  if (!Number.isInteger(limit) || limit < 1 || limit > maximum) {
    throw new RangeError("limit must be an integer from 1 to " + maximum);
  }
  return limit;
}

function encodeCursor(value) {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeCursor(cursor) {
  if (cursor === null || cursor === undefined) return null;
  if (typeof cursor !== "string" || cursor.length > 2048) fail("invalid_contract", "invalid knowledge cursor");
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!value || value.version !== 1 || typeof value.revision !== "string" ||
        typeof value.after !== "string" && !Number.isInteger(value.after)) {
      fail("invalid_contract", "invalid knowledge cursor");
    }
    return value;
  } catch (error) {
    if (error.code === "invalid_contract") throw error;
    fail("invalid_contract", "invalid knowledge cursor");
  }
}

function immutable(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) immutable(child);
    Object.freeze(value);
  }
  return value;
}

function normalizeSqliteRecord(row) {
  if (!row || typeof row !== "object" || !row.metadata || typeof row.metadata !== "object" || Array.isArray(row.metadata)) {
    fail("invalid_contract", "E004.1P record metadata is required for normalized knowledge access");
  }
  const metadata = row.metadata;
  for (const field of ["kind", "status", "confidence", "provenance", "evidenceRefs"]) {
    if (!Object.hasOwn(metadata, field)) fail("invalid_contract", "E004.1P metadata is missing " + field);
  }
  if (metadata.tags !== undefined && !Array.isArray(metadata.tags)) {
    fail("invalid_contract", "E004.1P metadata tags must be an array");
  }
  let normalized;
  try {
    normalized = normalizeKnowledgeRecord({
      id: row.id,
      content: row.content,
      kind: metadata.kind,
      status: metadata.status,
      confidence: metadata.confidence,
      tags: metadata.tags ?? [],
      provenance: metadata.provenance,
      evidenceRefs: metadata.evidenceRefs
    });
  } catch (error) {
    fail("invalid_contract", "E004.1P record cannot be normalized: " + error.message);
  }
  return {
    ...normalized,
    // E004.1P validates non-empty strings but stores their original bytes;
    // do not let the E004.2B normalizer trim the durable source content.
    id: row.id,
    content: row.content,
    createdAt: row.createdAt,
    ...(metadata.updatedAt === undefined ? {} : { updatedAt: metadata.updatedAt }),
    ...(metadata.confidenceMeaning === undefined ? {} : { confidenceMeaning: metadata.confidenceMeaning }),
    sourceMetadata: structuredClone(metadata)
  };
}

function normalizeClassificationRecord(record) {
  try {
    const normalized = normalizeKnowledgeRecord(record);
    return {
      ...normalized,
      ...(record.confidenceMeaning === undefined ? {} : { confidenceMeaning: record.confidenceMeaning })
    };
  } catch (error) {
    fail("invalid_contract", "E004.2B record cannot be normalized: " + error.message);
  }
}

function normalizeRelation(relation) {
  try {
    return normalizeKnowledgeRelation(relation);
  } catch (error) {
    fail("invalid_contract", "knowledge relation cannot be normalized: " + error.message);
  }
}

/**
 * Read-only NLCI projection over the authoritative E004.2B classification
 * object or E004.1P SQLite store. It deliberately exposes no write methods.
 */
export class KnowledgeReadAdapter {
  #classification;
  #store;
  #maxPageSize;

  constructor({ classification, store, maxPageSize = DEFAULT_PAGE_SIZE } = {}) {
    if (Boolean(classification) === Boolean(store)) {
      throw new TypeError("provide exactly one of classification or store");
    }
    if (classification && (
      typeof classification.getRecord !== "function" ||
      typeof classification.listRecords !== "function" ||
      typeof classification.listRelations !== "function"
    )) {
      throw new TypeError("classification must expose E004.2B read methods");
    }
    if (store && (
      typeof store.get !== "function" ||
      typeof store.listPage !== "function" ||
      typeof store.listRelations !== "function" ||
      !Number.isInteger(store.revision)
    )) {
      throw new TypeError("store must expose E004.1P read methods and revision");
    }
    this.#maxPageSize = assertPageSize(maxPageSize, MAX_PAGE_SIZE);
    this.#classification = classification ?? null;
    this.#store = store ?? null;
  }

  getKnowledgeRevision() {
    if (this.#classification) {
      const snapshot = this.#classification.snapshot();
      const digest = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
      return "e0042b:sha256:" + digest;
    }
    return "e0041p:revision:" + this.#store.revision;
  }

  getKnowledgeRecord(recordId) {
    if (typeof recordId !== "string" || !recordId.trim()) {
      throw new TypeError("recordId must be a non-empty string");
    }
    const row = this.#classification
      ? this.#classification.getRecord(recordId)
      : this.#store.get(recordId);
    if (!row) return null;
    return immutable(this.#classification
      ? normalizeClassificationRecord(row)
      : normalizeSqliteRecord(row));
  }

  listKnowledgeRecords({ limit = DEFAULT_PAGE_SIZE, cursor = null } = {}) {
    assertPageSize(limit, this.#maxPageSize);
    const revision = this.getKnowledgeRevision();
    const decoded = decodeCursor(cursor);
    if (decoded && decoded.revision !== revision) {
      fail("stale_snapshot", "knowledge changed since the cursor was issued");
    }

    let records;
    let next;
    if (this.#store) {
      const afterSequence = decoded?.after ?? 0;
      if (!Number.isInteger(afterSequence) || afterSequence < 0) {
        fail("invalid_contract", "invalid E004.1P sequence cursor");
      }
      const page = this.#store.listPage({ afterSequence, limit });
      records = page.records.map(normalizeSqliteRecord);
      next = page.nextCursor === null ? null : encodeCursor({
        version: 1, revision, after: page.nextCursor
      });
    } else {
      const afterId = decoded?.after ?? "";
      const all = this.#classification.listRecords()
        .map(normalizeClassificationRecord)
        .sort((a, b) => a.id.localeCompare(b.id));
      const remaining = afterId ? all.filter(record => record.id > afterId) : all;
      records = remaining.slice(0, limit);
      next = remaining.length > limit
        ? encodeCursor({ version: 1, revision, after: records.at(-1).id })
        : null;
    }

    if (this.getKnowledgeRevision() !== revision) {
      fail("stale_snapshot", "knowledge changed while the page was being read");
    }
    return immutable({ records, nextCursor: next, revision });
  }

  listKnowledgeRelations({ recordId = null, limit = DEFAULT_PAGE_SIZE, cursor = null } = {}) {
    assertPageSize(limit, this.#maxPageSize);
    if (recordId !== null && (typeof recordId !== "string" || !recordId.trim())) {
      throw new TypeError("recordId must be null or a non-empty string");
    }
    const revision = this.getKnowledgeRevision();
    const decoded = decodeCursor(cursor);
    if (decoded && decoded.revision !== revision) {
      fail("stale_snapshot", "knowledge changed since the cursor was issued");
    }
    if (decoded && typeof decoded.after !== "string") {
      fail("invalid_contract", "invalid relation cursor");
    }

    // Current E004.2B/E004.1P relation APIs return arrays rather than pages.
    // The adapter bounds its public page and flags this source limitation in docs.
    const raw = this.#classification
      ? this.#classification.listRelations()
      : (recordId ? this.#store.getRelationsFor(recordId) : this.#store.listRelations());
    const all = raw
      .map(normalizeRelation)
      .filter(relation => recordId === null || relation.from === recordId || relation.to === recordId)
      .sort((a, b) => a.id.localeCompare(b.id));
    const afterId = decoded?.after ?? "";
    const remaining = afterId ? all.filter(relation => relation.id > afterId) : all;
    const relations = remaining.slice(0, limit);
    if (this.getKnowledgeRevision() !== revision) {
      fail("stale_snapshot", "knowledge changed while relations were being read");
    }
    const nextCursor = remaining.length > limit
      ? encodeCursor({ version: 1, revision, after: relations.at(-1).id })
      : null;
    return immutable({ relations, nextCursor, revision });
  }
}
