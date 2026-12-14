const KURAL_ONE = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";

const LEXICON = new Map([
  ["அகர", { gloss: "the letter A", lemma: "அகரம்" }],
  ["முதல", { gloss: "first / foremost", lemma: "முதல்" }],
  ["எழுத்தெல்லாம்", { gloss: "all letters", lemma: "எழுத்து + எல்லாம்" }],
  ["ஆதி", { gloss: "primordial / first / origin", lemma: "ஆதி" }],
  ["பகவன்", { gloss: "Bhagavan / the revered divine one", lemma: "பகவன்" }],
  ["முதற்றே", { gloss: "is first / is primary", lemma: "முதல் (poetic form)" }],
  ["உலகு", { gloss: "the world", lemma: "உலகு" }]
]);

function tokenizeTamil(input) {
  return input
    .replace(/[।.!?]/g, "")
    .trim()
    .split(/\s+/u)
    .filter(Boolean);
}

export function translateTamil(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new TypeError("Tamil input must be a non-empty string");
  }

  const tokens = tokenizeTamil(input);
  const unknownTokens = tokens.filter(token => !LEXICON.has(token));
  if (unknownTokens.length) {
    return {
      status: "partial",
      input,
      unknownTokens,
      message: "Translation stopped: the current prototype has no reviewed lexical entry for every token."
    };
  }

  const normalized = input.trim().replace(/\s+/gu, " ").replace(/[.!?]$/u, "");
  if (normalized !== KURAL_ONE.replace(/[.!?]$/u, "")) {
    return {
      status: "lexical-analysis-only",
      input,
      tokens: tokens.map(surface => ({ surface, ...LEXICON.get(surface) })),
      message: "All words were found in the prototype lexicon, but no sentence-structure rule is available for this couplet."
    };
  }

  return {
    status: "candidate",
    input,
    tokens: tokens.map((surface, index) => ({
      position: index + 1,
      surface,
      ...LEXICON.get(surface)
    })),
    literalTranslation:
      "As the letter A is first among all letters, so the primordial Bhagavan is first in the world.",
    naturalTranslation:
      "Just as A is the first of all letters, the Primordial One is the first principle of the world.",
    notes: [
      "ஆதி பகவன் is rendered here as “the Primordial One”; religious and philosophical interpretations may differ.",
      "முதற்றே is treated as a poetic form conveying priority or being first."
    ],
    confidence: "prototype; requires review by a Tamil-language expert"
  };
}
