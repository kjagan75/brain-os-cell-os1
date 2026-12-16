import test from "node:test";
import assert from "node:assert/strict";
import { runReasoning } from "./reasoning-engine.mjs";

test("derives a two-hop conclusion and preserves a replayable proof trace", () => {
  const result = runReasoning({
    facts: [
      { id: "f1", predicate: "parent", args: ["ada", "ben"], status: "validated", sourceRef: "src:1" },
      { id: "f2", predicate: "parent", args: ["ben", "cy"], status: "observed", sourceRef: "src:2" }
    ],
    rules: [
      { id: "r1", premises: [{ predicate: "parent", args: ["$x", "$y"] }, { predicate: "parent", args: ["$y", "$z"] }], conclusion: { predicate: "grandparent", args: ["$x", "$z"] } }
    ]
  });
  const derived = result.derivedFacts.find(fact => fact.predicate === "grandparent");
  assert.ok(derived);
  assert.deepEqual(derived.args, ["ada", "cy"]);
  assert.deepEqual(result.proofTrace[0].premiseIds, ["f1", "f2"]);
  assert.equal(derived.status, "inferred");
  assert.equal(result.status, "completed");
});

test("supports multi-hop inference through derived facts", () => {
  const result = runReasoning({
    facts: [{ id: "f1", predicate: "parent", args: ["a", "b"] }, { id: "f2", predicate: "parent", args: ["b", "c"] }, { id: "f3", predicate: "parent", args: ["c", "d"] }],
    rules: [
      { id: "r1", premises: [{ predicate: "parent", args: ["$x", "$y"] }, { predicate: "parent", args: ["$y", "$z"] }], conclusion: { predicate: "ancestor", args: ["$x", "$z"] } },
      { id: "r2", premises: [{ predicate: "ancestor", args: ["$x", "$z"] }, { predicate: "parent", args: ["$z", "$w"] }], conclusion: { predicate: "ancestor", args: ["$x", "$w"] } }
    ]
  });
  assert.ok(result.facts.some(fact => fact.predicate === "ancestor" && fact.args.join(",") === "a,c"));
  assert.ok(result.facts.some(fact => fact.predicate === "ancestor" && fact.args.join(",") === "a,d"));
});

test("hypotheses and refuted facts are excluded from trusted inference", () => {
  const result = runReasoning({
    facts: [
      { id: "h1", predicate: "has_key", args: ["sam"], status: "hypothesis" },
      { id: "x1", predicate: "has_lock", args: ["sam"], status: "refuted" }
    ],
    rules: [{ id: "r1", premises: [{ predicate: "has_key", args: ["$x"] }], conclusion: { predicate: "can_open", args: ["$x"] } }]
  });
  assert.equal(result.derivedFacts.length, 0);
  assert.equal(result.excludedFacts.length, 2);
});

test("reports opposite-polarity conclusions rather than silently selecting one", () => {
  const result = runReasoning({
    facts: [
      { id: "f1", predicate: "door_open", args: ["d1"], polarity: "positive" },
      { id: "f2", predicate: "door_open", args: ["d1"], polarity: "negative" }
    ]
  });
  assert.equal(result.status, "conflicted");
  assert.equal(result.contradictions.length, 1);
});

test("rejects malformed rules and enforces deterministic resource bounds", () => {
  assert.throws(() => runReasoning({ rules: [{ id: "empty", premises: [], conclusion: { predicate: "x", args: [] } }] }), /at least one premise/);
  assert.throws(() => runReasoning({ facts: [{ id: "f1", predicate: "p", args: ["a"] }], rules: [
    { id: "unsafe", premises: [{ predicate: "p", args: ["$x"] }], conclusion: { predicate: "q", args: ["$y"] } }
  ] }), /unbound conclusion variable/);
  assert.throws(() => runReasoning({ facts: [{ id: "f1", predicate: "p", args: [] }], limits: { maxFacts: 1, maxRules: 1, maxDerivations: 1 }, rules: [
    { id: "r1", premises: [{ predicate: "p", args: [] }], conclusion: { predicate: "q", args: [] } },
    { id: "r2", premises: [{ predicate: "q", args: [] }], conclusion: { predicate: "r", args: [] } }
  ] }), /maxFacts/);
});
