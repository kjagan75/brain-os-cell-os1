const LANGUAGES = new Set(["ta", "en"]);
const REVIEW_STATES = new Set(["candidate", "reviewed", "approved", "rejected"]);
const UNIT_TYPES = new Set(["lexeme", "phrase", "sentence", "grammar-rule", "semantic-frame"]);
const ALIGNMENT_TYPES = new Set(["translation", "literal-translation", "paraphrase", "gloss", "phrase-equivalent"]);

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const confidenceValid = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

function validateProvenance(provenance, errors, prefix = "provenance") {
  if (!isObject(provenance)) {
    errors.push(`${prefix} must be an object`);
    return;
  }
  for (const field of ["sourceId", "sourceType", "locator", "licence"]) {
    if (!nonEmpty(provenance[field])) errors.push(`${prefix}.${field} is required`);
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

/**
 * Validate a canonical language-learning record.
 * This validates structure only; it does not assert that a linguistic claim is true.
 */
export function validateLanguageRecord(input) {
  const errors = [];
  if (!isObject(input)) return { valid: false, errors: ["record must be an object"] };

  if (input.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!nonEmpty(input.recordId)) errors.push("recordId is required");
  if (!LANGUAGES.has(input.language)) errors.push("language must be 'ta' or 'en'");
  if (!UNIT_TYPES.has(input.unitType)) errors.push("unitType is not supported");
  if (!nonEmpty(input.register)) errors.push("register is required");
  if (!nonEmpty(input.surface)) errors.push("surface is required");
  if (!nonEmpty(input.normalised)) errors.push("normalised is required");
  if (input.normalised && input.normalised !== input.normalised.normalize("NFC").trim()) {
    errors.push("normalised must be NFC-normalised and trimmed");
  }
  if (!REVIEW_STATES.has(input.reviewStatus)) errors.push("reviewStatus is invalid");
  if (!Array.isArray(input.claims)) errors.push("claims must be an array");
  else input.claims.forEach((claim, index) => validateClaim(claim, index, errors));
  validateProvenance(input.provenance, errors);
  return { valid: errors.length === 0, errors };
}

/**
 * Produce a canonical, detached record after structural validation.
 * No inferred lemma, meaning, translation or confidence is added.
 */
export function normaliseLanguageRecord(input) {
  const candidate = isObject(input) ? {
    ...input,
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
  if (side.language !== expectedLanguage) errors.push(`${prefix}.language must be '${expectedLanguage}'`);
  if (!nonEmpty(side.text)) errors.push(`${prefix}.text is required`);
  if (!isObject(side.span) ||
      !Number.isInteger(side.span.start) ||
      !Number.isInteger(side.span.end) ||
      side.span.start < 0 ||
      side.span.end <= side.span.start) {
    errors.push(`${prefix}.span must have integer start/end offsets with end > start`);
  }
}

/** Validate a directional bilingual alignment between two language records. */
export function validateAlignmentRecord(input) {
  const errors = [];
  if (!isObject(input)) return { valid: false, errors: ["alignment must be an object"] };
  if (input.schemaVersion !== 1) errors.push("schemaVersion must be 1");
  if (!nonEmpty(input.alignmentId)) errors.push("alignmentId is required");
  if (!LANGUAGES.has(input.sourceLanguage)) errors.push("sourceLanguage must be 'ta' or 'en'");
  if (!LANGUAGES.has(input.targetLanguage)) errors.push("targetLanguage must be 'ta' or 'en'");
  if (input.sourceLanguage === input.targetLanguage) errors.push("sourceLanguage and targetLanguage must differ");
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
  return structuredClone(input);
}
