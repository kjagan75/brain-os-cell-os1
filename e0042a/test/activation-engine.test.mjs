import test from "node:test";
import assert from "node:assert/strict";
import { DeterministicActivationEngine } from "../src/activation-engine.mjs";

const chain = () => ({
  neurons: [
    { id: "a", activation: 1, threshold: 0.5 },
    { id: "b", activation: 0, threshold: 0.5 },
    { id: "c", activation: 0, threshold: 0.5 }
  ],
  synapses: [
    { id: "ab", from: "a", to: "b", kind: "excitatory", weight: 0.8 },
    { id: "bc", from: "b", to: "c", kind: "excitatory", weight: 0.8 }
  ]
});

test("excitatory propagation is synchronous: a wave cannot cascade through a newly fired neuron", () => {
  const engine = new DeterministicActivationEngine(chain());
  const first = engine.step();
  assert.equal(first.neurons.find(n => n.id === "b").activation, 0.8);
  assert.equal(first.neurons.find(n => n.id === "c").activation, 0);
  assert.deepEqual(first.firedAtStart, ["a"]);
  assert.deepEqual(first.firedAtEnd, ["a", "b"]);
  const second = engine.step();
  assert.ok(Math.abs(second.neurons.find(n => n.id === "c").activation - 0.64) < 1e-12);
  assert.deepEqual(second.firedAtStart, ["a", "b"]);
});

test("inhibitory synapse suppresses target activation", () => {
  const engine = new DeterministicActivationEngine({
    neurons: [{ id: "source", activation: 1 }, { id: "target", activation: 0.8, threshold: 0.5 }],
    synapses: [{ id: "inhibit", from: "source", to: "target", kind: "inhibitory", weight: 0.7 }]
  });
  const result = engine.step();
  assert.ok(Math.abs(result.neurons.find(n => n.id === "target").activation - 0.1) < 1e-12);
  assert.deepEqual(result.firedAtEnd, ["source"]);
});

test("threshold, decay and external stimulus are applied in the documented order", () => {
  const engine = new DeterministicActivationEngine({
    neurons: [{ id: "n", activation: 0.4, threshold: 0.5, decayRate: 0.5 }]
  });
  const result = engine.step({ stimuli: { n: 0.35 } });
  assert.equal(result.contributions[0].decayedActivation, 0.2);
  assert.equal(result.neurons[0].activation, 0.55);
  assert.deepEqual(result.firedAtStart, []);
  assert.deepEqual(result.firedAtEnd, ["n"]);
});

test("inputs are not mutated and output ordering is stable", () => {
  const input = {
    neurons: [{ id: "z" }, { id: "a" }],
    synapses: [{ id: "z-a", from: "z", to: "a", kind: "excitatory", weight: 0.4 }]
  };
  const before = structuredClone(input);
  const engine = new DeterministicActivationEngine(input);
  engine.step();
  assert.deepEqual(input, before);
  assert.deepEqual(engine.getState().neurons.map(n => n.id), ["a", "z"]);
});

test("same inputs produce byte-equivalent deterministic wave traces", () => {
  const a = new DeterministicActivationEngine(chain()).step();
  const b = new DeterministicActivationEngine(chain()).step();
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test("invalid neuron, synapse and stimulus values fail closed", () => {
  assert.throws(() => new DeterministicActivationEngine({ neurons: [{ id: "x" }, { id: "x" }] }), /duplicate neuron/);
  assert.throws(() => new DeterministicActivationEngine({ neurons: [{ id: "x" }], synapses: [{ id: "s", from: "x", to: "missing", kind: "excitatory", weight: 1 }] }), /endpoint not found/);
  assert.throws(() => new DeterministicActivationEngine({ neurons: [{ id: "x" }], synapses: [{ id: "s", from: "x", to: "x", kind: "unknown", weight: 1 }] }), /kind/);
  assert.throws(() => new DeterministicActivationEngine({ neurons: [{ id: "x", activation: 2 }] }), /activation/);
  const engine = new DeterministicActivationEngine({ neurons: [{ id: "x" }] });
  assert.throws(() => engine.step({ stimuli: { missing: 1 } }), /not found/);
  assert.throws(() => engine.step({ stimuli: { x: -0.1 } }), /stimulus/);
});

test("run is bounded and reports quiescence or max-wave stop reason", () => {
  const quiescent = new DeterministicActivationEngine({ neurons: [{ id: "n", activation: 0, threshold: 0.5 }] })
    .run({ stimuli: { n: 0.2 }, maxWaves: 5 });
  assert.equal(quiescent.stopReason, "quiescent");
  assert.equal(quiescent.waves.length, 1);
  const bounded = new DeterministicActivationEngine({ neurons: [{ id: "n", activation: 1, threshold: 0.5 }] })
    .run({ maxWaves: 2 });
  assert.equal(bounded.stopReason, "max-waves");
  assert.equal(bounded.waves.length, 2);
  assert.throws(() => new DeterministicActivationEngine({ neurons: [{ id: "n" }] }).run({ maxWaves: 0 }), /maxWaves/);
});
