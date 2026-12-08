import test from "node:test";
import assert from "node:assert/strict";
import { evaluateKuralAgainstReference } from "../src/kural-reference-evaluator.mjs";

const kural2 = "கற்றதனால் ஆய பயனென்கொல் வாலறிவன் நற்றாள் தொழாஅர் எனின்.";

test("Kural 2 incomplete translation is not promoted by words in its explanation", () => {
  const result = evaluateKuralAgainstReference({
    query: kural2,
    candidate: {
      text: "Translation: By the power of learning, the good fruit of knowledge, the noble tree of wisdom, enshrined.\nExplanation: These qualities are preserved or revered."
    }
  });
  assert.equal(result.status, "fail");
  assert.equal(result.confidence, 0.75);
  assert.deepEqual(result.details.missingConceptGroups, [
    ["worship", "adore", "revere", "feet"]
  ]);
});

test("Kural 2 reference-aligned translation passes phrase-level concept checks", () => {
  const result = evaluateKuralAgainstReference({
    query: kural2,
    candidate: {
      text: "Translation: What is the use of learning, if one does not worship the good feet of the One who is possessed of pure knowledge?\nExplanation: This asks what learning is worth without reverence for wisdom."
    }
  });
  assert.equal(result.status, "pass");
  assert.equal(result.confidence, 1);
});

test("Kural 2 explanation cannot substitute for a missing labelled translation", () => {
  const result = evaluateKuralAgainstReference({
    query: kural2,
    candidate: {
      text: "Explanation: Learning, worship, feet and pure knowledge are all discussed here."
    }
  });
  assert.equal(result.status, "fail");
  assert.equal(result.confidence, 0);
});
