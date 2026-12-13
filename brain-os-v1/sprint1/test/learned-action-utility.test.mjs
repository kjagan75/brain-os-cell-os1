import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { ActionUtilityModel, collectActionUtilityExperience, runLearnedActionUtilityExperiment } from "../src/learned-action-utility.mjs";

test("learned action utility estimates observed goal improvement with uncertainty", () => {
  const rows = [];
  for (let i = 0; i < 24; i++) rows.push({ z: [0.01 * i, 0], action: 0.5, utility: 0.1 + i * 0.001 });
  const model = new ActionUtilityModel(rows, { minEffectiveSupport: 2 });
  const estimate = model.estimate([0.04, 0], 0.5);
  assert.equal(estimate.supported, true);
  assert.ok(Number.isFinite(estimate.mean));
  assert.ok(Number.isFinite(estimate.standardError));
  assert.ok(estimate.standardError > 0);
  assert.ok(estimate.effectiveSupport >= 2);
});

test("utility model abstains outside observed state-action support", () => {
  const rows = Array.from({ length: 24 }, (_, i) => ({
    z: [i * 0.001, i * 0.001], action: -1, utility: 0.01
  }));
  const model = new ActionUtilityModel(rows, { minEffectiveSupport: 2, maxDistance: 0.1 });
  const estimate = model.estimate([5, 5], 1);
  assert.equal(estimate.supported, false);
});

test("Sprint 1.1.2 learns utility on calibration data and freezes before paired test", () => {
  const dir = mkdtempSync(join(tmpdir(), "brain-os-learned-utility-"));
  const agent = new Sprint1Agent(join(dir, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 260 }));
    const rows = collectActionUtilityExperience(agent, { seeds: [14101, 14102], steps: 30 });
    assert.equal(rows.length, 60);
    const result = runLearnedActionUtilityExperiment(agent, {
      calibrationSeeds: [14101, 14102],
      validationSeeds: [14201, 14202],
      testSeeds: [14301, 14302, 14303],
      changedDynamicsSeeds: [14401, 14402],
      alternateSensorSeeds: [14501, 14502],
      calibrationSteps: 30,
      confidenceMultipliers: [0, 1],
      supportSettings: [1, 2]
    });
    assert.equal(result.protocol.frozenBeforeTest, true);
    assert.equal(result.protocol.seedSplitsDisjoint, true);
    assert.equal(result.protocol.calibrationExperienceCount, 60);
    assert.equal(result.test.gated.episodes, 3);
    assert.equal(result.test.modelOnly.episodes, 3);
    assert.equal(result.test.random.episodes, 3);
    assert.ok(Number.isFinite(result.pairedEvidence.gatedVsModelOnly.mean));
    assert.equal(typeof result.acceptance.gatePass, "boolean");
  } finally {
    agent.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
