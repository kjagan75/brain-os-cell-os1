const REVIEW_STATES = new Set(["candidate", "reviewed", "approved", "rejected"]);
const UNIT_TYPES = new Set(["lexeme", "phrase", "sentence", "grammar-rule", "semantic-frame"]);
const ALIGNMENT_TYPES = new Set(["translation", "literal-translation", "paraphrase", "gloss", "phrase-equivalent"]);

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const confidenceValid = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

function validLanguageTag(value) {
  if (!nonEmpty(value)) return false;
  try { return Intl.getCanonicalLocales(value).length === 1; }
  catch { return false; }
}

function validateProvenance(provenance, errors, prefix = "provenance") {
  if (!isObject(provenance)) {
    errors.push(`${prefix} must be an object`);
    return;
  }
  for (const field of ["sourceId", "sourceType", "locator", "licence", "recordedAt"]) {
    if (!nonEmpty(provenance[field])) errors.push(`${prefix}.${field} is required`);
  }
  if (nonEmpty(provenance.recordedAt) &&
      (!Number.isFinite(Date.parse(provenance.recordedAt)) || !/^\d{4}-\d{2}-\d{2}T/.test(provenance.recordedAt))) {
    errors.push(`${prefix}.recordedAt must be an ISO-8601 timestamp`);
  }
}

function validateClaim(claim, index, errors) {
  const prefix = `claims[${index}]`;
  if (!isObject(claim)) {
    errors.push(`${prefix} must be an object`);
    return;
  }
  for (const field of ["claimId", "type", "value"]) {
    if (claim[field] === undefined || claim[field] === null ||
        (typeof claim[field] === "string" && !claim[field].trim())) {
      errors.push(`${prefix}.${field} is required`);
    }
  }
  if (!confidenceValid(claim.confidence)) errors.push(`${prefix}.confidence must be between 0 and 1`);
  if (!Array.isArray(claim.evidenceRefs) || claim.evidenceRefs.some(ref => !nonEmpty(ref))) {
    errors.push(`${prefix}.evidenceRefs must be an array of non-empty references`);
  }
}

/** Structural validation only: a valid record is not proof that its linguistic claims are true. */
export function validateLanguageRecord(input) {
  const errors = [];
  if (!isObject(input)) return { valid: false, errors: ["record must be an object"] };
  if (input.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!nonEmpty(input.recordId)) errors.push("recordId is required");
  if (!validLanguageTag(input.language)) errors.push("language must be a valid BCP-47 language tag");
  if (!UNIT_TYPES.has(input.unitType)) errors.push("unitType is not supported");
  if (!nonEmpty(input.register)) errors.push("register is required");
  if (!nonEmpty(input.surface)) errors.push("surface is required");
  if (!nonEmpty(input.normalised)) errors.push("normalised is required");
  if (input.normalised && input.normalised !== input.normalised.normalize("NFC").trim()) {
    errors.push("normalised must be NFC-normalised and trimmed");
  }
  if (!REVIEW_STATES.has(input.reviewStatus)) errors.push("reviewStatus is invalid");
  if (!Array.isArray(input.claims) || input.claims.length === 0) errors.push("claims must be a non-empty array");
  else input.claims.forEach((claim, index) => validateClaim(claim, index, errors));
  validateProvenance(input.provenance, errors);
  return { valid: errors.length === 0, errors };
}

/** Return a canonical detached record. Never invent a lemma, meaning, translation or confidence. */
export function normaliseLanguageRecord(input) {
  const candidate = isObject(input) ? {
    ...input,
    language: validLanguageTag(input.language) ? Intl.getCanonicalLocales(input.language)[0] : input.language,
    surface: typeof input.surface === "string" ? input.surface.trim() : input.surface,
    normalised: typeof input.normalised === "string"
      ? input.normalised.normalize("NFC").trim()
      : typeof input.surface === "string" ? input.surface.normalize("NFC").trim() : input.normalised
  } : input;
  const result = validateLanguageRecord(candidate);
  if (!result.valid) {
    const error = new TypeError(`Invalid language record: ${result.errors.join("; ")}`);
    error.validationErrors = result.errors;
    throw error;
  }
  return structuredClone(candidate);
}

function validateAlignedSide(side, expectedLanguage, prefix, errors) {
  if (!isObject(side)) {
    errors.push(`${prefix} must be an object`);
    return;
  }
  if (!nonEmpty(side.recordId)) errors.push(`${prefix}.recordId is required`);
  const expectedCanonical = validLanguageTag(expectedLanguage) ? Intl.getCanonicalLocales(expectedLanguage)[0] : null;
  if (!validLanguageTag(side.language) || expectedCanonical === null ||
      Intl.getCanonicalLocales(side.language)[0] !== expectedCanonical) {
    errors.push(`${prefix}.language must match ${expectedLanguage}`);
  }
  if (!nonEmpty(side.text)) errors.push(`${prefix}.text is required`);
  if (!isObject(side.span) ||
      !Number.isInteger(side.span.start) ||
      !Number.isInteger(side.span.end) ||
      side.span.start < 0 ||
      side.span.end <= side.span.start ||
      (nonEmpty(side.text) && side.span.end > Array.from(side.text).length)) {
    errors.push(`${prefix}.span must have integer start/end offsets with end > start`);
  }
}

/** Validate a directional alignment; offsets are Unicode code-point offsets, not UTF-16 indices. */
export function validateAlignmentRecord(input) {
  const errors = [];
  if (!isObject(input)) return { valid: false, errors: ["alignment must be an object"] };
  if (input.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!nonEmpty(input.alignmentId)) errors.push("alignmentId is required");
  if (!validLanguageTag(input.sourceLanguage)) errors.push("sourceLanguage must be a valid BCP-47 language tag");
  if (!validLanguageTag(input.targetLanguage)) errors.push("targetLanguage must be a valid BCP-47 language tag");
  if (validLanguageTag(input.sourceLanguage) && validLanguageTag(input.targetLanguage) &&
      Intl.getCanonicalLocales(input.sourceLanguage)[0] === Intl.getCanonicalLocales(input.targetLanguage)[0]) {
    errors.push("sourceLanguage and targetLanguage must differ");
  }
  if (!ALIGNMENT_TYPES.has(input.relationType)) errors.push("relationType is invalid");
  if (!nonEmpty(input.context)) errors.push("context is required");
  if (!REVIEW_STATES.has(input.reviewStatus)) errors.push("reviewStatus is invalid");
  if (!confidenceValid(input.confidence)) errors.push("confidence must be between 0 and 1");
  validateAlignedSide(input.source, input.sourceLanguage, "source", errors);
  validateAlignedSide(input.target, input.targetLanguage, "target", errors);
  validateProvenance(input.provenance, errors);
  return { valid: errors.length === 0, errors };
}

export function normaliseAlignmentRecord(input) {
  const result = validateAlignmentRecord(input);
  if (!result.valid) {
    const error = new TypeError(`Invalid alignment record: ${result.errors.join("; ")}`);
    error.validationErrors = result.errors;
    throw error;
  }
  const copy = structuredClone(input);
  copy.sourceLanguage = Intl.getCanonicalLocales(copy.sourceLanguage)[0];
  copy.targetLanguage = Intl.getCanonicalLocales(copy.targetLanguage)[0];
  copy.source.language = copy.sourceLanguage;
  copy.target.language = copy.targetLanguage;
  return copy;
}

export const LANGUAGE_LEARNING_SCHEMA_VERSION = 1;
