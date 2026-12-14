import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { createBootstrapSequence } from "../src/world.mjs";
import { runConditionalUncertaintyCalibrationRefinement } from "../src/conditional-uncertainty-calibration-refinement.mjs";

test("E1.2.1 freezes estimators and reports stratified conditional coverage with confidence intervals", () => {
  const directory = mkdtempSync(join(tmpdir(), "brain-os-e121-"));
  const agent = new Sprint1Agent(join(directory, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 300 }));
    const result = runConditionalUncertaintyCalibrationRefinement(agent, {
      trainingSeeds: Array.from({ length: 8 }, (_, i) => 19500 + i),
      alignmentSeeds: [19600, 19601, 19602, 19603],
      countPerCell: 24,
      calibrationSeedBase: 21000,
      validationSeedBase: 31000,
      testSeedBase: 41000,
      steps: 32,
      horizon: 6,
      minCalibrationSamples: 12,
      minTestSamples: 12
    });
    assert.equal(result.protocol.modelParametersChanged, false);
    assert.equal(result.protocol.estimatorFeaturesChanged, false);
    assert.equal(result.protocol.plannerChanged, false);
    assert.equal(result.protocol.actionSelectionChanged, false);
    assert.equal(result.protocol.hiddenSimulatorStateUsedByLearner, false);
    assert.equal(result.samples.calibrationRequested, 24 * 15);
    assert.equal(result.samples.untouchedTestRequested, 24 * 15);
    assert.equal(result.protocol.seedStreamsDisjoint, true);
    for (const estimator of ["production", "candidate"]) {
      assert.equal(Object.keys(result.test[estimator].byActionRegion).length, 15);
      assert.ok(Object.values(result.test[estimator].byActionRegion).every(cell =>
        Array.isArray(cell.coverageWilson95) && cell.coverageWilson95.length === 2));
      assert.ok(result.test[estimator].supportRate > 0);
    }
  } finally {
    agent.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("E1.2.1 refuses to silently pass missing or underpowered conditional cells", () => {
  const directory = mkdtempSync(join(tmpdir(), "brain-os-e121-gates-"));
  const agent = new Sprint1Agent(join(directory, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 300 }));
    const result = runConditionalUncertaintyCalibrationRefinement(agent, {
      trainingSeeds: Array.from({ length: 8 }, (_, i) => 19500 + i),
      alignmentSeeds: [19600, 19601, 19602, 19603],
      countPerCell: 12,
      calibrationSeedBase: 22000,
      validationSeedBase: 32000,
      testSeedBase: 42000,
      steps: 24,
      horizon: 6,
      minCalibrationSamples: 20,
      minTestSamples: 20
    });
    assert.equal(result.gates.pass, false);
    assert.ok(Object.values(result.gates.candidate).some(value => value === false));
  } finally {
    agent.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
