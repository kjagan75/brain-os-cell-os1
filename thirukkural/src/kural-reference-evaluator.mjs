import { createEvidenceValidationPolicy } from "../../brain-os/learning/evidence-validation.mjs";
import { PROJECT_MADURAI_REFERENCE } from "../fixtures/project-madurai-kural-reference.mjs";

const normalize = value => String(value ?? "").toLocaleLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();

function locateKural(query) {
  const normalized = String(query ?? "").normalize("NFC");
  return PROJECT_MADURAI_REFERENCE.kurals.find(item => normalized.includes(item.tamil));
}

export function evaluateKuralAgainstReference({ query, candidate } = {}) {
  const reference = locateKural(query);
  if (!reference) return { status: "not_evaluated", confidence: 0, error: "No exact Tamil reference fixture matched this request" };
  const answer = normalize(candidate?.text);
  const matched = reference.concepts.map(group => group.some(term => answer.includes(normalize(term))));
  const coverage = matched.filter(Boolean).length / reference.concepts.length;
  return {
    status: matched.every(Boolean) ? "pass" : "fail",
    confidence: Number(coverage.toFixed(3)),
    contradiction: false,
    details: {
      kural: reference.number,
      matchedConcepts: matched.filter(Boolean).length,
      requiredConcepts: matched.length,
      missingConceptGroups: reference.concepts.filter((_, index) => !matched[index])
    }
  };
}

export function createThirukkuralReferenceValidator() {
  return createEvidenceValidationPolicy({
    resolveEvidence: async ({ query }) => {
      const reference = locateKural(query);
      if (!reference) return [];
      return [{
        sourceRef: `${PROJECT_MADURAI_REFERENCE.source}#kural-${reference.number}`,
        sourceType: "primary_translation"
      }];
    },
    verifyEvidence: async item => {
      const reference = PROJECT_MADURAI_REFERENCE.kurals.find(kural =>
        item.sourceRef === `${PROJECT_MADURAI_REFERENCE.source}#kural-${kural.number}`
      );
      return {
        verified: Boolean(reference),
        supports: Boolean(reference),
        confidence: reference ? 0.95 : 0
      };
    },
    evaluateCandidate: async ({ query, candidate }) => evaluateKuralAgainstReference({ query, candidate })
  });
}
