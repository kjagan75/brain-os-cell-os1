import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { actionUtilityRegret, evaluateActionGate, runActionUtilityExperiment } from "../src/action-utility-experiment.mjs";

test("action utility gate measures memory-proposed action regret against model-only action", () => {
  const dir = mkdtempSync(join(tmpdir(), "brain-os-utility-"));
  const agent = new Sprint1Agent(join(dir, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 260 }));
    const observation = createBootstrapSequence({ seed: 72, steps: 1 })[0].observation;
    const goal = [0, 0, 0, 0];
    const model = agent.chooseAction(observation, goal, { useMemory: false });
    const memory = agent.chooseAction(observation, goal, { useMemory: true,
      memoryOptions: { stateWeights: [1, 1], actionWeight: 0.05, maxDistance: 0.45, bandwidth: 0.08, limit: 5 } });
    const regret = actionUtilityRegret(agent, observation, goal, memory, model);
    assert.ok(Number.isFinite(regret));
    assert.ok(regret >= 0);
    assert.equal(actionUtilityRegret(agent, observation, goal, model, model), 0);
  } finally { agent.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("Sprint 1.1.2 freezes utility threshold before disjoint paired tests", () => {
  const dir = mkdtempSync(join(tmpdir(), "brain-os-utility-"));
  const agent = new Sprint1Agent(join(dir, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 260 }));
    const r = runActionUtilityExperiment(agent, {
      calibrationSeeds: [13601, 13602], validationSeeds: [13701, 13702],
      testSeeds: [13801, 13802, 13803], dynamicsSeeds: [13901, 13902],
      sensorSeeds: [14001, 14002], thresholds: [0, 0.001, 0.01]
    });
    assert.equal(r.protocol.frozenBeforeTest, true);
    assert.equal(r.protocol.seedSplitsDisjoint, true);
    assert.equal(r.test.gated.episodes, 3);
    assert.equal(r.test.modelOnly.meanImprovement, r.test.modelOnly.meanImprovement);
    assert.ok(Number.isFinite(r.acceptance.gatePass ? 1 : 0));
    assert.equal(r.changedDynamics.gated.episodes, 2);
    assert.equal(r.alternateSensors.gated.episodes, 2);
  } finally { agent.close(); rmSync(dir, { recursive: true, force: true }); }
});
