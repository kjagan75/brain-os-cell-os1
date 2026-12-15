import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runM1536D } from '../src/m15-3-6d-root-cause.mjs';

test('M15.3.6D uses disjoint train, development and confirmation partitions and reserves C final-test seeds', () => {
  const path = join(tmpdir(), 'm15-3-6d-test.json');
  try {
    const report = runM1536D({ outputPath: path });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    const all = [...report.design.trainingSeeds, ...report.design.developmentSeeds, ...report.design.confirmationSeeds];
    assert.equal(new Set(all).size, all.length);
    assert.equal(report.design.trainingEpisodes, 160);
    assert.equal(report.design.developmentEpisodes, 160);
    assert.equal(report.design.confirmationEpisodes, 240);
    assert.equal(report.design.finalTestSeeds19501to19600Accessed, false);
    assert.equal(report.promotionAllowed, false);
    assert.equal(report.plannerIntegration, false);
    assert.equal(report.determinism.every(item => item.identicalReplays === item.replayComparisons), true);
    assert.equal(saved.schema, 'm15-3-6d-root-cause-v1');
    assert.ok(report.confirmationSupportAndCalibration.count > 0);
    assert.equal(report.confirmationSupportAndCalibration.count, report.confirmationSupportAndCalibration.supportedCount + report.confirmationSupportAndCalibration.abstainedCount);
    assert.ok(report.confirmationSupportAndCalibration.predictionCoverage <= 1);
    assert.equal(report.confirmationSupportAndCalibration.supportStrata['0']?.abstained ?? 0, report.confirmationSupportAndCalibration.abstainedCount);
  } finally { rmSync(path, { force: true }); }
});
