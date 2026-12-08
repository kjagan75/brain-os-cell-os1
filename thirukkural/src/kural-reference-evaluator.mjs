import { createEvidenceValidationPolicy } from "../../brain-os/learning/evidence-validation.mjs";
import { PROJECT_MADURAI_REFERENCE } from "../fixtures/project-madurai-kural-reference.mjs";

const normalize = value => String(value ?? "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function locateKural(query) {
  const normalized = String(query ?? "").normalize("NFC");
  return PROJECT_MADURAI_REFERENCE.kurals.find(item => normalized.includes(item.tamil));
}

function translationSection(candidateText) {
  const text = String(candidateText ?? "").trim();
  const labelled = text.match(/(?:^|\\n)\\s*translation\\s*:\\s*([\\s\\S]*?)(?=\\n\\s*explanation\\s*:|$)/i);
  if (labelled) return labelled[1].trim();

  // A plain unsectioned candidate is itself the translation. If an
  // Explanation section exists, require an explicit Translation label.
  // This keeps explanation-only text from rescuing an inaccurate translation.
  if (/(?:^|\\n)\\s*explanation\\s*:/i.test(text)) return "";
  return text;
}
function containsPhrase(text, phrase) {
  const normalizedText = ` ${normalize(text)} `;
  const normalizedPhrase = ` ${normalize(phrase)} `;
  return normalizedPhrase.length > 2 && normalizedText.includes(normalizedPhrase);
}

export function evaluateKuralAgainstReference({ query, candidate } = {}) {
  const reference = locateKural(query);
  if (!reference) return { status: "not_evaluated", confidence: 0, error: "No exact Tamil reference fixture matched this request" };

  // Only the translation itself is assessed. Terms appearing only in the
  // model's explanation must not rescue a missing or inaccurate translation.
  const translation = translationSection(candidate?.text);
  if (!translation) {
    return {
      status: "fail",
      confidence: 0,
      contradiction: false,
      error: "A labelled Translation section is required for reference evaluation",
      details: {
        kural: reference.number,
        matchedConcepts: 0,
        requiredConcepts: reference.concepts.length,
        missingConceptGroups: reference.concepts
      }
    };
  }

  // Match whole normalized phrases, not substrings: e.g. "revere" must not
  // match "revered". This avoids promoting fluent but semantically incomplete
  // model output based on incidental words in its explanation.
  const matched = reference.concepts.map(group => group.some(term => containsPhrase(translation, term)));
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
