const BOOKS = new Set(["aram", "porul", "inbam"]);
const REVIEW_STATES = new Set(["draft", "reviewed", "approved"]);
const CLAIM_STATES = new Set(["candidate", "reviewed", "validated"]);
const SOURCE_TYPES = new Set(["primary_text", "lexicon", "grammar", "translation", "commentary", "review", "generated"]);
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;
const confidenceValid = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;

function requireValue(condition, message) {
  if (!condition) throw new TypeError(message);
}

function validateEvidenceRefs(refs, label) {
  requireValue(Array.isArray(refs), label + " must be an array");
  for (const ref of refs) requireValue(nonEmpty(ref), label + " entries must be non-empty strings");
}

function validateClaim(claim, label) {
  requireValue(isObject(claim), label + " must be an object");
  requireValue(nonEmpty(claim.text), label + ".text is required");
  requireValue(CLAIM_STATES.has(claim.status), label + ".status is invalid");
  requireValue(nonEmpty(claim.author), label + ".author is required");
  requireValue(confidenceValid(claim.confidence), label + ".confidence must be between 0 and 1");
  validateEvidenceRefs(claim.evidenceRefs, label + ".evidenceRefs");
  if (claim.status !== "candidate") {
    requireValue(claim.evidenceRefs.length > 0, label + " requires evidence before review/validation");
  }
  return structuredClone(claim);
}

export function normalizeKuralRecord(input) {
  requireValue(isObject(input), "Kural record must be an object");
  requireValue(input.schemaVersion === 1, "schemaVersion must be 1");
  requireValue(/^TK-\d{4}$/.test(input.id), "id must use TK-0001 format");
  requireValue(Number.isInteger(input.number) && input.number >= 1 && input.number <= 1330, "number must be 1..1330");
  requireValue(input.id === "TK-" + String(input.number).padStart(4, "0"), "id and number must agree");
  requireValue(BOOKS.has(input.book), "book must be aram, porul or inbam");
  requireValue(Number.isInteger(input.chapter) && input.chapter >= 1 && input.chapter <= 133, "chapter must be 1..133");
  requireValue(isObject(input.sourceText), "sourceText is required");
  requireValue(nonEmpty(input.sourceText.tamil), "sourceText.tamil is required");
  requireValue(nonEmpty(input.sourceText.editionId), "sourceText.editionId is required");
  requireValue(nonEmpty(input.sourceText.locator), "sourceText.locator is required");
  requireValue(nonEmpty(input.sourceText.rightsStatus), "sourceText.rightsStatus is required");

  requireValue(Array.isArray(input.tokens) && input.tokens.length > 0, "tokens must be a non-empty array");
  const positions = new Set();
  const tokens = input.tokens.map((token, index) => {
    requireValue(isObject(token), "token " + index + " must be an object");
    requireValue(Number.isInteger(token.position) && token.position >= 1, "token position must be positive");
    requireValue(!positions.has(token.position), "token positions must be unique");
    positions.add(token.position);
    requireValue(nonEmpty(token.surface), "token surface is required");
    requireValue(Array.isArray(token.glossCandidates) && token.glossCandidates.length > 0, "each token needs at least one gloss candidate");
    for (const gloss of token.glossCandidates) requireValue(nonEmpty(gloss), "gloss candidates must be non-empty strings");
    return structuredClone(token);
  }).sort((a, b) => a.position - b.position);

  requireValue(isObject(input.translations), "translations is required");
  const literal = validateClaim(input.translations.literal, "translations.literal");
  const contextual = validateClaim(input.translations.contextual, "translations.contextual");
  requireValue(isObject(input.explanation), "explanation is required");
  const plainEnglish = validateClaim(input.explanation.plainEnglish, "explanation.plainEnglish");

  requireValue(Array.isArray(input.interpretations), "interpretations must be an array");
  const interpretations = input.interpretations.map((item, index) => {
    const claim = validateClaim(item, "interpretations[" + index + "]");
    requireValue(nonEmpty(item.perspective), "interpretation perspective is required");
    return { ...claim, perspective: item.perspective };
  });

  requireValue(Array.isArray(input.modernApplications), "modernApplications must be an array");
  const modernApplications = input.modernApplications.map((item, index) => {
    const claim = validateClaim(item, "modernApplications[" + index + "]");
    requireValue(item.attribution === "illustrative_application", "modern application must be labelled illustrative_application");
    return { ...claim, attribution: item.attribution };
  });

  requireValue(Array.isArray(input.provenance) && input.provenance.length > 0, "provenance must be a non-empty array");
  const provenance = input.provenance.map((item, index) => {
    requireValue(isObject(item), "provenance[" + index + "] must be an object");
    requireValue(nonEmpty(item.id), "provenance id is required");
    requireValue(SOURCE_TYPES.has(item.sourceType), "provenance sourceType is invalid");
    requireValue(nonEmpty(item.description), "provenance description is required");
    requireValue(nonEmpty(item.locator), "provenance locator is required");
    requireValue(nonEmpty(item.rightsStatus), "provenance rightsStatus is required");
    return structuredClone(item);
  });

  requireValue(isObject(input.review), "review is required");
  requireValue(REVIEW_STATES.has(input.review.status), "review status is invalid");
  if (input.review.status === "approved") {
    requireValue(Array.isArray(input.review.reviewers) && input.review.reviewers.length > 0, "approved record requires reviewers");
    requireValue(nonEmpty(input.review.reviewedAt), "approved record requires reviewedAt");
  }

  return {
    schemaVersion: 1, id: input.id, number: input.number, book: input.book, chapter: input.chapter,
    sourceText: structuredClone(input.sourceText), tokens, translations: { literal, contextual },
    explanation: { plainEnglish }, interpretations, modernApplications, provenance, review: structuredClone(input.review)
  };
}
