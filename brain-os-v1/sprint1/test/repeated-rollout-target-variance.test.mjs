import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Sprint1Agent } from "../src/agent.mjs";
import { ACTIONS, createBootstrapSequence } from "../src/world.mjs";
import { runRepeatedRolloutTargetVarianceDiagnostic } from "../src/repeated-rollout-target-variance.mjs";

test("repeated-rollout diagnostic holds start state and first action fixed while varying continuation seeds", () => {
  const dir = mkdtempSync(join(tmpdir(), "brain-os-target-variance-"));
  const agent = new Sprint1Agent(join(dir, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 260 }));
    const options = {
      pairs: [
        { seed: 14001, action: ACTIONS[0] },
        { seed: 14002, action: ACTIONS[3] }
      ],
      repeats: 5,
      horizon: 4,
      gamma: 0.85,
      continuationSeedBase: 88000
    };
    const result = runRepeatedRolloutTargetVarianceDiagnostic(agent, options);
    const replay = runRepeatedRolloutTargetVarianceDiagnostic(agent, options);

    assert.equal(result.protocol.initialStateHeldFixedWithinPair, true);
    assert.equal(result.protocol.firstActionHeldFixedWithinPair, true);
    assert.equal(result.protocol.continuationSeedsIndependentByRepeat, true);
    assert.equal(result.protocol.totalRollouts, 10);
    assert.equal(result.perSeed.length, 2);
    assert.deepEqual(result, replay, "fixed seeds must reproduce byte-for-byte equivalent evidence");
    for (const pair of result.perSeed) {
      assert.equal(pair.repeats, 5);
      assert.equal(pair.returns.length, 5);
      assert.equal(new Set(pair.returns.map(row => row.continuationSeed)).size, 5);
      assert.ok(Number.isFinite(pair.meanReturn));
      assert.ok(Number.isFinite(pair.continuationVariance));
      assert.ok(pair.continuationVariance >= 0);
      assert.ok(pair.returns.every(row => Number.isFinite(row.discountedReturn)));
    }
    assert.ok(Number.isFinite(result.summary.meanWithinPairContinuationVariance));
    assert.ok(Number.isFinite(result.summary.betweenPairMeanVariance));
  } finally {
    agent.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("repeated-rollout diagnostic rejects invalid repeat counts and actions", () => {
  const dir = mkdtempSync(join(tmpdir(), "brain-os-target-variance-invalid-"));
  const agent = new Sprint1Agent(join(dir, "brain.sqlite"));
  try {
    agent.bootstrap(createBootstrapSequence({ seed: 41, steps: 260 }));
    assert.throws(
      () => runRepeatedRolloutTargetVarianceDiagnostic(agent, {
        pairs: [{ seed: 1, action: 0 }], repeats: 1
      }),
      /repeats must be an integer/
    );
    assert.throws(
      () => runRepeatedRolloutTargetVarianceDiagnostic(agent, {
        pairs: [{ seed: 1, action: 99 }], repeats: 2
      }),
      /valid first action/
    );
  } finally {
    agent.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
