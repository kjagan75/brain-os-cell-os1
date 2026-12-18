import test from "node:test";
import assert from "node:assert/strict";
import { selectInformativeProbe } from "../src/probe-selector.mjs";

test("selects the probe with greatest expected information gain", () => {
  const result = selectInformativeProbe([
    { id: "weak", outcomeProbabilities: [0.95, 0.05] },
    { id: "balanced", outcomeProbabilities: [0.5, 0.5] }
  ]);
  assert.equal(result.id, "balanced");
  assert.equal(result.expectedInformationGainBits, 1);
});

test("uses deterministic tie-breaking and rejects invalid probability distributions", () => {
  assert.equal(selectInformativeProbe([
    { id: "z", outcomeProbabilities: [0.5, 0.5] },
    { id: "a", outcomeProbabilities: [0.5, 0.5] }
  ]).id, "a");
  assert.throws(() => selectInformativeProbe([{ id: "bad", outcomeProbabilities: [0.2, 0.2] }]), /sum to 1/);
});
