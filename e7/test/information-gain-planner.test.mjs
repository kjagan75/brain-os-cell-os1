import test from "node:test";
import assert from "node:assert/strict";
import { chooseObservation, rankObservations } from "../src/information-gain-planner.mjs";

const prior = [
  { hypothesis: "A", probability: 0.5 },
  { hypothesis: "B", probability: 0.5 }
];

const candidates = () => [
  {
    id: "expensive-perfect", cost: 4, prior,
    outcomes: [
      { id: "reveals-A", probability: 0.5, posterior: [{ hypothesis: "A", probability: 1 }] },
      { id: "reveals-B", probability: 0.5, posterior: [{ hypothesis: "B", probability: 1 }] }
    ]
  },
  {
    id: "cheap-partial", cost: 1, prior,
    outcomes: [
      { id: "some-info", probability: 0.5, posterior: prior },
      { id: "other-info", probability: 0.5, posterior: prior }
    ]
  }
];

test("ranks expected information gain per observation cost", () => {
  const ranked = rankObservations(candidates());
  assert.equal(ranked[0].id, "expensive-perfect");
  assert.equal(ranked[0].informationGain, 1);
  assert.equal(ranked[0].informationGainPerCost, 0.25);
  assert.equal(ranked[1].informationGain, 0);
});

test("chooses the highest positive expected information gain per cost", () => {
  assert.equal(chooseObservation(candidates()).selected, "expensive-perfect");
});

test("returns abstention when every available observation has zero information gain", () => {
  const result = chooseObservation([candidates()[1]]);
  assert.equal(result.selected, null);
  assert.equal(result.reason, "no-positive-expected-information-gain");
});

test("breaks exact ties deterministically by request ID", () => {
  const make = id => ({
    id, cost: 1, prior,
    outcomes: [
      { id: "a", probability: 0.5, posterior: [{ hypothesis: "A", probability: 1 }] },
      { id: "b", probability: 0.5, posterior: [{ hypothesis: "B", probability: 1 }] }
    ]
  });
  assert.equal(rankObservations([make("z"), make("a")])[0].id, "a");
});

test("rejects invalid priors, outcomes, costs and inconsistent posterior distributions", () => {
  assert.throws(() => rankObservations([{ ...candidates()[0], cost: 0 }]), /positive finite/);
  assert.throws(() => rankObservations([{ ...candidates()[0], latentTruth: "A" }]), /undeclared fields/);
  assert.throws(() => rankObservations([{ ...candidates()[0], outcomes: [{ ...candidates()[0].outcomes[0], evaluatorLabel: "A" }] }]), /invalid outcome/);
  assert.throws(() => rankObservations([{ ...candidates()[0], prior: [{ hypothesis: "A", probability: 0.4 }] }]), /sum to 1/);
  assert.throws(() => rankObservations([{ ...candidates()[0], outcomes: [] }]), /requires predicted outcomes/);
  assert.throws(() => rankObservations([{
    id: "bad-posterior", cost: 1, prior,
    outcomes: [{ id: "impossible", probability: 1, posterior: [{ hypothesis: "A", probability: 1 }] }]
  }]), /posterior probabilities must average back to the prior/);
});

test("ranking is pure and does not mutate candidate evidence", () => {
  const input = candidates();
  const before = structuredClone(input);
  rankObservations(input);
  assert.deepEqual(input, before);
});
