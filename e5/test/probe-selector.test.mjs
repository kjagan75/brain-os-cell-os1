import test from "node:test";
import assert from "node:assert/strict";
import { selectInformativeProbe } from "../src/probe-selector.mjs";

const informative = { hypothesisPriors: [0.5, 0.5], outcomeLikelihoods: [[0.99, 0.01], [0.01, 0.99]] };
const uninformative = { hypothesisPriors: [0.5, 0.5], outcomeLikelihoods: [[0.5, 0.5], [0.5, 0.5]] };

test("selects maximum expected posterior entropy reduction, not maximum outcome entropy", () => {
  const result = selectInformativeProbe([{ id: "balanced-but-useless", ...uninformative }, { id: "diagnostic", ...informative }]);
  assert.equal(result.id, "diagnostic");
  assert.ok(result.expectedInformationGainBits > 0.9);
  assert.ok(result.expectedPosteriorEntropyBits < result.priorEntropyBits);
});

test("reports zero information gain when outcomes are independent of hypotheses", () => {
  const result = selectInformativeProbe([{ id: "uninformative", ...uninformative }]);
  assert.equal(result.expectedInformationGainBits, 0);
});

test("uses deterministic tie-breaking and rejects invalid priors or likelihood rows", () => {
  assert.equal(selectInformativeProbe([{ id: "z", ...informative }, { id: "a", ...informative }]).id, "a");
  assert.throws(() => selectInformativeProbe([{ id: "one-hypothesis", hypothesisPriors: [1], outcomeLikelihoods: [[0.5, 0.5]] }]), /at least two/);
  assert.throws(() => selectInformativeProbe([{ id: "bad", hypothesisPriors: [0.2, 0.2], outcomeLikelihoods: [[0.5, 0.5], [0.5, 0.5]] }]), /hypothesisPriors/);
  assert.throws(() => selectInformativeProbe([{ id: "bad", hypothesisPriors: [0.5, 0.5], outcomeLikelihoods: [[0.2, 0.2], [0.5, 0.5]] }]), /likelihood row/);
});
