import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

test("E7.6 held-out evaluator is deterministic and reports all frozen seed-level denominators", () => {
  const first = execFileSync(process.execPath, ["e7/src/run-evaluation.mjs"], { encoding: "utf8" });
  const second = execFileSync(process.execPath, ["e7/src/run-evaluation.mjs"], { encoding: "utf8" });
  assert.equal(first, second);
  const report = JSON.parse(first);
  assert.equal(report.seeds.length, 8);
  assert.equal(report.perSeed.length, 8);
  assert.equal(report.ticksPerSeed, 12);
  assert.equal(report.controls.duplicateFrameReplayProtected, true);
  assert.equal(report.controls.heldOutSeedsDisjoint, true);
  for (const metric of Object.values(report.metrics)) {
    assert.ok(metric.total > 0);
    assert.ok(metric.coverage > 0 && metric.coverage <= 1);
    assert.ok(metric.accuracy >= 0 && metric.accuracy <= 1);
  }
  assert.ok(report.limitations.length >= 3);
});

test("E7.6 report does not claim general intelligence or real-world perception", () => {
  const report = JSON.parse(execFileSync(process.execPath, ["e7/src/run-evaluation.mjs"], { encoding: "utf8" }));
  assert.equal(report.learnerInputsExcludeEvaluatorTruth, true);
  assert.ok(report.limitations.some(item => /semantic identity inference/.test(item)));
  assert.ok(report.limitations.some(item => /concept drift/.test(item)));
});
