import { createHash, randomUUID } from "node:crypto";

const MAX_TEXT_LENGTH = 10_000;
const MAX_RECORD_ID_LENGTH = 128;
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

function canonicalTimestamp(value, label) {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/.test(value)) {
    throw new TypeError(label + " must be a canonical ISO-8601 UTC timestamp");
  }
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) {
    throw new TypeError(label + " must be a valid canonical ISO-8601 UTC timestamp");
  }
  return value;
}

function freezeRecord(record) {
  Object.freeze(record.provenance);
  return Object.freeze(record);
}

function hashText(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/**
 * Create a versioned envelope for raw English text.
 * The language is declared by this API contract; no language detection or
 * linguistic interpretation is performed at this stage.
 */
export function createEnglishInputRecord({
  text,
  recordId = randomUUID(),
  receivedAt = new Date().toISOString()
} = {}) {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new TypeError("text must be non-empty raw English text");
  }
  if (text.length > MAX_TEXT_LENGTH) {
    throw new RangeError("text must be at most " + MAX_TEXT_LENGTH.toLocaleString("en-US") + " UTF-16 code units");
  }
  if (!nonEmpty(recordId) || recordId.length > MAX_RECORD_ID_LENGTH) {
    throw new TypeError("recordId must be a non-empty string of at most " + MAX_RECORD_ID_LENGTH + " characters");
  }

  const timestamp = canonicalTimestamp(receivedAt, "receivedAt");
  return freezeRecord({
    schemaVersion: 1,
    capability: "NLCI-001",
    recordId,
    language: "en",
    inputType: "raw_text",
    text,
    textSha256: hashText(text),
    provenance: {
      sourceType: "user_input",
      sourceRef: "nlci-input:" + recordId,
      recordedAt: timestamp
    },
    receivedAt: timestamp
  });
}

/** Validate an NLCI-001 envelope and return an immutable defensive copy. */
export function validateEnglishInputRecord(record) {
  if (!isObject(record)) throw new TypeError("input record must be an object");
  if (record.schemaVersion !== 1) throw new Error("unsupported NLCI input schemaVersion");
  if (record.capability !== "NLCI-001") throw new Error("input capability must be NLCI-001");
  if (record.language !== "en") throw new Error("input language declaration must be en");
  if (record.inputType !== "raw_text") throw new Error("inputType must be raw_text");
  if (typeof record.text !== "string" || record.text.trim().length === 0) {
    throw new TypeError("text must be non-empty raw English text");
  }
  if (record.text.length > MAX_TEXT_LENGTH) {
    throw new RangeError("text must be at most " + MAX_TEXT_LENGTH.toLocaleString("en-US") + " UTF-16 code units");
  }
  if (!nonEmpty(record.recordId) || record.recordId.length > MAX_RECORD_ID_LENGTH) {
    throw new TypeError("recordId must be a non-empty string of at most " + MAX_RECORD_ID_LENGTH + " characters");
  }

  const receivedAt = canonicalTimestamp(record.receivedAt, "receivedAt");
  if (!isObject(record.provenance) ||
      record.provenance.sourceType !== "user_input" ||
      record.provenance.sourceRef !== "nlci-input:" + record.recordId) {
    throw new Error("input provenance is invalid");
  }
  let recordedAt;
  try {
    recordedAt = canonicalTimestamp(record.provenance.recordedAt, "provenance.recordedAt");
  } catch {
    throw new Error("input provenance is invalid");
  }
  if (recordedAt !== receivedAt) throw new Error("input provenance is invalid");

  if (typeof record.textSha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(record.textSha256) ||
      record.textSha256 !== hashText(record.text)) {
    throw new Error("input content hash does not match the exact original text");
  }

  return freezeRecord({
    schemaVersion: 1,
    capability: "NLCI-001",
    recordId: record.recordId,
    language: "en",
    inputType: "raw_text",
    text: record.text,
    textSha256: record.textSha256,
    provenance: {
      sourceType: "user_input",
      sourceRef: record.provenance.sourceRef,
      recordedAt
    },
    receivedAt
  });
}
