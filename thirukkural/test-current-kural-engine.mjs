import assert from "node:assert/strict";
import { translateTamilSentence } from "./src/tamil-language.mjs";

const kural = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";
const result = translateTamilSentence(kural);
process.stdout.write(JSON.stringify({
  request: kural,
  status: result.status,
  literalTranslation: result.literalTranslation,
  naturalTranslation: result.naturalTranslation,
  grammar: result.grammar,
  semanticRepresentation: result.semanticRepresentation
}, null, 2) + "\n");

assert.equal(result.status, "candidate");
assert.equal(result.naturalTranslation,
  "Just as A is the first of all letters, the Primordial One is the first principle of the world.");
assert.equal(result.analysis.length, 7);
