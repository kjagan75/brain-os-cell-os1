import test from "node:test";
import assert from "node:assert/strict";
import { runCognitiveEngine } from "./cognitive-engine.mjs";

const createdAt = "2026-12-10T12:00:00.000Z";
const evidence = {
  id: "water-cycle-source",
  content: "Water evaporates from surfaces; water vapour cools and condenses into droplets.",
  kind: "observation",
  status: "validated",
  confidence: 0.98,
  tags: ["water-cycle", "evaporation", "condensation"],
  provenance: {
    sourceType: "experiment",
    sourceRef: "fixture:water-cycle-reference",
    recordedAt: createdAt
  },
  evidenceRefs: ["fixture://science/water-cycle#source-1"]
};
const criteria = ["Identify evaporation", "Explain condensation"];
const capabilities = [
  {
    actionId: "concept.identify-evaporation",
    risk: "low",
    satisfiesCriteria: [criteria[0]],
    requiresValidatedKnowledge: ["water-cycle-source"],
    buildInput: ({ task }) => ({ goal: task.goal, concept: "evaporation" })
  },
  {
    actionId: "concept.explain-condensation",
    risk: "low",
    satisfiesCriteria: [criteria[1]],
    dependsOn: ["concept.identify-evaporation"],
    requiresValidatedKnowledge: ["water-cycle-source"],
    buildInput: ({ task }) => ({ goal: task.goal, concept: "condensation" })
  }
];
const registry = new Map(capabilities.map(item => [
  item.actionId,
  { actionId: item.actionId, risk: item.risk }
]));
const input = () => ({
  taskId: "science-explanation-001",
  goal: "Explain two stages of the water cycle using the supplied source",
  constraints: ["Use only retrieved validated evidence"],
  successCriteria: criteria,
  createdAt,
  retrieveKnowledge: async query => {
    assert.equal(query.taskId, "science-explanation-001");
    return [evidence];
  },
  capabilities,
  registry
});

test("runs a general-purpose goal-to-evidence-to-plan cycle without domain-specific workflow code", async () => {
  const result = await runCognitiveEngine(input());
  assert.equal(result.engine, "brain-os-general-cognitive-engine");
  assert.equal(result.task.status, "ready");
  assert.deepEqual(result.cognition.knowledge.validatedEvidence.map(item => item.id), ["water-cycle-source"]);
  assert.deepEqual(result.planning.plan.actions.map(item => item.actionId), [
    "concept.identify-evaporation",
    "concept.explain-condensation"
  ]);
  assert.deepEqual(result.planning.plan.actions[1].dependsOn, [result.planning.plan.actions[0].stepId]);
  assert.equal(result.planning.trace.modelUsed, false);
  assert.equal(result.governance.modelUsed, false);
  assert.equal(result.stages.executionPerformed, false);
  assert.equal(result.execution.status, "not_started");
  assert.equal(result.completion.status, "not_evaluated");
  assert.deepEqual(result.completion.openSuccessCriteria, criteria);
});

test("is deterministic for identical goal, evidence and capability inputs", async () => {
  const first = await runCognitiveEngine(input());
  const second = await runCognitiveEngine(input());
  assert.deepEqual(first.task, second.task);
  assert.deepEqual(first.planning, second.planning);
  assert.deepEqual(first.cognition.attention, second.cognition.attention);
});

test("does not invent evidence or plan around missing validated knowledge", async () => {
  const args = input();
  args.retrieveKnowledge = async () => [];
  await assert.rejects(() => runCognitiveEngine(args), /required validated knowledge is unavailable/);
});

test("fails closed when success criteria, retrieval or declared capabilities are missing", async () => {
  const args = input();
  await assert.rejects(() => runCognitiveEngine({ ...args, successCriteria: [] }), /explicit success criteria/);
  await assert.rejects(() => runCognitiveEngine({ ...args, retrieveKnowledge: undefined }), /retrieveKnowledge adapter is required/);
  await assert.rejects(() => runCognitiveEngine({ ...args, capabilities: [] }), /capability catalogue is required/);
  await assert.rejects(() => runCognitiveEngine({ ...args, registry: {} }), /registered capability map is required/);
});

test("rejects a capability catalogue that does not cover every declared success criterion", async () => {
  const args = input();
  args.capabilities = [capabilities[0]];
  args.registry = new Map([[capabilities[0].actionId, { actionId: capabilities[0].actionId, risk: "low" }]]);
  await assert.rejects(() => runCognitiveEngine(args), /no registered capability covers success criterion/);
});
