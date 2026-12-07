import { translateTamil } from "./tamil-translator.mjs";

export const KURAL_ONE_TAMIL = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";

const provenance = {
  sourceType: "imported_knowledge",
  sourceRef: "thirukkural-prototype:kural-1",
  recordedAt: "2026-12-07T20:00:00.000Z"
};

function record({ id, content, kind, status, tags, confidence }) {
  return {
    id,
    content,
    kind,
    status,
    confidence,
    tags,
    provenance,
    evidenceRefs: []
  };
}

/**
 * Seed a clearly labelled prototype candidate into the shared BRAIN-OS store.
 * The current bounded TLI lexicon/parser supplies the candidate; BRAIN-OS
 * persists and retrieves it but does not yet compose a general translation.
 */
export function createKuralOneKnowledgeSeed(input = KURAL_ONE_TAMIL) {
  const translated = translateTamil(input);
  if (translated.status !== "candidate") {
    throw new Error("Kural 1 seed requires a complete candidate from the current Tamil prototype");
  }

  const tamilId = "thirukkural:kural-0001:tamil";
  const translationId = "thirukkural:kural-0001:translation-candidate";
  const explanationId = "thirukkural:kural-0001:interpretive-notes";

  const records = [
    record({
      id: tamilId,
      content: input,
      kind: "observation",
      status: "observed",
      confidence: 1,
      tags: ["thirukkural", "kural:1", "language:ta", "source-text"]
    }),
    record({
      id: translationId,
      content: translated.naturalTranslation,
      kind: "concept",
      status: "hypothesis",
      confidence: 0.6,
      tags: ["thirukkural", "kural:1", "language:en", "translation:candidate"]
    }),
    record({
      id: explanationId,
      content: translated.notes.join(" "),
      kind: "concept",
      status: "hypothesis",
      confidence: 0.6,
      tags: ["thirukkural", "kural:1", "language:en", "interpretive-notes"]
    })
  ];

  const relations = [
    {
      id: "thirukkural:kural-0001:source-to-translation",
      from: tamilId,
      to: translationId,
      type: "associated_with",
      status: "proposed",
      confidence: 0.6,
      provenance,
      evidenceRefs: []
    },
    {
      id: "thirukkural:kural-0001:translation-to-notes",
      from: translationId,
      to: explanationId,
      type: "derived_from",
      status: "proposed",
      confidence: 0.6,
      provenance,
      evidenceRefs: []
    }
  ];

  return {
    input,
    prototypeStatus: translated.status,
    translationSource: "bounded-tamil-prototype-lexicon-and-kural-1-rule",
    translationCandidate: translated.naturalTranslation,
    literalCandidate: translated.literalTranslation,
    confidence: translated.confidence,
    records,
    relations
  };
}
