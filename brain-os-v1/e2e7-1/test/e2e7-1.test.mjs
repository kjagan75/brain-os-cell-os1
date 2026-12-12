import test from "node:test";
import assert from "node:assert/strict";
import { MechanismIdentifier } from "../src/identifier.mjs";
import { CANDIDATE_CENTRES, makeRng, noisyResponse } from "../src/world.mjs";
import { OnlinePolynomialModel, stableMechanism, newChangingMechanism, runRetentionTrial } from "../src/retention.mjs";
import { runBenchmark } from "../src/benchmark.mjs";

test("Bayesian identifier updates only from intervention and observed response", () => {
  const learner = new MechanismIdentifier();
  const random = makeRng(22);
  for (let i = 0; i < 8; i++) learner.update(-1, noisyResponse(-1, -1, random));
  assert.equal(learner.prediction(), -1);
  assert.ok(learner.confidence() > 0.99);
});

test("information gain selects a discriminative intervention", () => {
  const learner = new MechanismIdentifier();
  assert.ok(Number.isFinite(learner.expectedInformationGain(-1)));
  assert.ok(Number.isFinite(learner.selectIntervention()));
});

test("independent polynomial model learns and predicts a mechanism", () => {
  const model = new OnlinePolynomialModel();
  for (let i = 0; i < 80; i++) {
    const x = -1 + 2 * i / 79;
    model.observe(x, stableMechanism(x));
  }
  assert.ok(Math.abs(model.predict(0.37) - stableMechanism(0.37)) < 1e-4);
});

test("selective retention preserves unchanged mechanism while adapting changed one", () => {
  const result = runRetentionTrial(44, 30);
  assert.ok(result.selectiveStableMae < result.globalStableMae);
  assert.ok(result.selectiveChangedMae < 0.03);
  assert.ok(result.globalChangedMae < 0.03);
});

test("benchmark retains balanced identification and retention evidence", () => {
  const result = runBenchmark(2);
  assert.equal(result.perTrial.informationGain.length, 6);
  assert.equal(result.perTrial.random.length, 6);
  assert.equal(result.perTrial.retention.length, 20);
  assert.equal(CANDIDATE_CENTRES.length, 3);
});
