import test from "node:test";
import assert from "node:assert/strict";
import { createThirukkuralReferenceValidator, evaluateKuralAgainstReference } from "./kural-reference-evaluator.mjs";
import { PROJECT_MADURAI_REFERENCE } from "../fixtures/project-madurai-kural-reference.mjs";

test("reference fixture identifies Kural 1 and its independent source", () => {
  assert.equal(PROJECT_MADURAI_REFERENCE.source, "https://www.projectmadurai.org/pm_etexts/pdf/pm0153.pdf#page=2");
  assert.equal(PROJECT_MADURAI_REFERENCE.kurals.length, 7);
  assert.equal(PROJECT_MADURAI_REFERENCE.kurals[0].number, 1);
});

test("Kural 1 candidate covering the reference concepts passes the semantic benchmark", () => {
  const result = evaluateKuralAgainstReference({
    query: `Translate Tamil: ${PROJECT_MADURAI_REFERENCE.kurals[0].tamil}`,
    candidate: { text: "The letter A is first among letters, and God is first in the world." }
  });
  assert.equal(result.status, "pass");
  assert.equal(result.confidence, 1);
});

test("wrong Kural 3 output about a tree leaf and rain fails the reference benchmark", () => {
  const result = evaluateKuralAgainstReference({
    query: `Translate Tamil: ${PROJECT_MADURAI_REFERENCE.kurals.find(item => item.number === 3).tamil}`,
    candidate: { text: "The leaf of the tree is united with the root, and the earth is nourished by the rain." }
  });
  assert.equal(result.status, "fail");
  assert.ok(result.details.missingConceptGroups.length >= 3);
});

test("wrong Kural 6 output cannot pass merely because it mentions five", () => {
  const result = evaluateKuralAgainstReference({
    query: `Translate Tamil: ${PROJECT_MADURAI_REFERENCE.kurals.find(item => item.number === 6).tamil}`,
    candidate: { text: "The five kinds of the fool, from the path of folly, he walks away." }
  });
  assert.equal(result.status, "fail");
});

test("unmatched Tamil input is not validated by unrelated Kural evidence", async () => {
  const validate = createThirukkuralReferenceValidator();
  const result = await validate({
    query: "Translate this unrelated Tamil sentence",
    candidate: { provider: "qwen", model: "qwen3:1.7b", text: "Some answer" }
  });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.verifiedEvidenceCount, 0);
});

test("Kural 2 incorrect response missing worship and feet is rejected", async () => {
  const validate = createThirukkuralReferenceValidator();
  const kural = PROJECT_MADURAI_REFERENCE.kurals.find(item => item.number === 2);
  const result = await validate({
    query: `Translate the following Tamil text: ${kural.tamil}`,
    candidate: { provider: "qwen", model: "qwen3:1.7b", text: "The benefit of learning is knowledge, wisdom and the fruit of the good." }
  });
  assert.equal(result.status, "hypothesis");
  assert.equal(result.review.evaluatorStatus, "fail");
});

test("observed weak Qwen Kural 1 output is rejected for omitting the letter-A proposition", () => {
  const result = evaluateKuralAgainstReference({
    query: `Translate Tamil: ${PROJECT_MADURAI_REFERENCE.kurals[0].tamil}`,
    candidate: { text: "The first letters of the world are all the creations of the supreme deity." }
  });
  assert.equal(result.status, "fail");
  assert.equal(result.details.matchedConcepts, 0);
});

test("observed weak Kural 7 response is rejected for changing the subject and meaning", () => {
  const kural = PROJECT_MADURAI_REFERENCE.kurals.find(item => item.number === 7);
  const result = evaluateKuralAgainstReference({
    query: `Translate Tamil: ${kural.tamil}`,
    candidate: { text: "If he is not beloved by me, then he has come to me as a stranger, and his mind has changed." }
  });
  assert.equal(result.status, "fail");
  assert.ok(result.details.missingConceptGroups.length >= 3);
});
