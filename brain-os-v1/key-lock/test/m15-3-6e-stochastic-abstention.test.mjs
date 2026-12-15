import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runM1536E } from '../src/m15-3-6e-stochastic-abstention.mjs';

test('M15.3.6E partitions are disjoint and confirmation is never used for tuning', () => {
  const path = join(tmpdir(), 'm15-3-6e-test.json');
  try {
    const report = runM1536E({ outputPath: path });
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    const seeds = [...report.design.trainingSeeds, ...report.design.validationSeeds, ...report.design.confirmationSeeds];
    assert.equal(new Set(seeds).size, seeds.length);
    assert.equal(report.design.trainingEpisodes, 80);
    assert.equal(report.design.validationEpisodes, 60);
    assert.equal(report.design.confirmationEpisodes, 100);
    assert.equal(report.design.estimatorFrozenAfterTraining, true);
    assert.equal(report.design.confirmationUsedForTuning, false);
    assert.equal(report.design.finalTest19501to19600Accessed, false);
    assert.equal(report.promotionAllowed, false);
    assert.equal(report.plannerIntegration, false);
    assert.equal(saved.schema, 'm15-3-6e-stochastic-abstention-v1');
  } finally { rmSync(path, { force: true }); }
});

test('M15.3.6E treats genuinely unsupported contexts as abstentions', () => {
  const report = runM1536E();
  assert.equal(report.unknownContext.abstains, true);
  assert.equal(report.unknownContext.support, 0);
  assert.ok(report.metricsByRegime['unseen-layout'].guarded.abstained > 0);
});

test('M15.3.6E separates stochastic, shifted and unseen-layout evaluation', () => {
  const report = runM1536E();
  assert.ok(report.metricsByRegime['in-domain'].frequency.observations > 0);
  assert.ok(report.metricsByRegime['shifted-dynamics'].bayesian.observations > 0);
  assert.ok(report.metricsByRegime['unseen-layout'].guarded.coverage < 1);
  assert.equal(report.decisionComparison.guardedInDomain.decisions, report.decisionComparison.inDomain.decisions);\n  assert.equal(report.decisionComparison.inDomain.decisions, 2880);\n  assert.equal(report.decisionComparison.shifted.decisions, 4800);
});
