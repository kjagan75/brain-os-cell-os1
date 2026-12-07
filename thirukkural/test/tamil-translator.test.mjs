import test from "node:test";
import assert from "node:assert/strict";
import { translateTamil } from "../src/tamil-translator.mjs";

const kural = "அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு.";

test("translates raw Tamil Kural 1 input without a pre-written record", () => {
  const result = translateTamil(kural);
  assert.equal(result.status, "candidate");
  assert.equal(result.tokens.length, 7);
  assert.match(result.naturalTranslation, /Primordial One/);
});

test("reports unknown words rather than inventing a translation", () => {
  const result = translateTamil("அகர அறியாதசொல்");
  assert.equal(result.status, "partial");
  assert.deepEqual(result.unknownTokens, ["அறியாதசொல்"]);
});

test("does not compose a full sentence when grammar rule is unavailable", () => {
  const result = translateTamil("அகர முதல");
  assert.equal(result.status, "lexical-analysis-only");
});
