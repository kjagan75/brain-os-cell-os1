import test from 'node:test';
import assert from 'node:assert/strict';
import {
  conditionalGain, buildSufficientStatistics, fitConditionalForward,
  standardizeTrainingRows, elasticNetAlphaMax, elasticNetAlphaGrid, fitElasticNet
} from '../src/clm-v012-selectors.mjs';
import { generateRows } from '../src/representation-discovery-world.mjs';

function stats2(g00, g01, g11, c0, c1, y2 = 10) {
  const gram = Array.from({ length: 64 }, () => Array(64).fill(0));
  gram[0][0] = g00; gram[0][1] = gram[1][0] = g01; gram[1][1] = g11;
  const cross = Array(64).fill(0); cross[0] = c0; cross[1] = c1;
  return { n: 10, gram, cross, y2 };
}
function solve2(a, b, d, x, y) {
  const determinant = a * d - b * b;
  return [(d * x - b * y) / determinant, (a * y - b * x) / determinant];
}
function objective2(stats, indices, ridge) {
  if (indices.length === 1) return stats.y2 - stats.cross[indices[0]] ** 2 /
    (stats.gram[indices[0]][indices[0]] + ridge);
  const [a, b] = solve2(stats.gram[0][0] + ridge, stats.gram[0][1],
    stats.gram[1][1] + ridge, stats.cross[0], stats.cross[1]);
  return stats.y2 - stats.cross[0] * a - stats.cross[1] * b;
}

test('conditional gain equals direct regularised objective reduction', () => {
  const stats = stats2(4, 1, 3, 2, 3);
  const ridge = 0.1;
  const before = objective2(stats, [0], ridge);
  const after = objective2(stats, [0, 1], ridge);
  const result = conditionalGain(stats, [0], 1, ridge);
  assert.ok(Math.abs(result.gain - (before - after)) < 1e-10);
  assert.ok(result.conditionalEnergy > 0);
});

test('conditional gain rejects a duplicate feature after its twin is selected', () => {
  const stats = stats2(4, 4, 4, 4, 4);
  const result = conditionalGain(stats, [0], 1, 1e-8);
  assert.ok(result.gain < 1e-6, `duplicate gain was ${result.gain}`);
});

test('conditional gain remains finite and deterministic for near-collinear candidates', () => {
  const stats = stats2(4, 3.999999, 4.000001, 2, 2.000001);
  const a = conditionalGain(stats, [0], 1, 1e-8);
  const b = conditionalGain(stats, [0], 1, 1e-8);
  assert.deepEqual(a, b);
  assert.ok(Number.isFinite(a.gain));
  assert.ok(Number.isFinite(a.conditionalEnergy));
});

test('conditional forward selector uses the fixed grammar and complexity stopping rule', () => {
  const rows = generateRows({ seed: 2001, mapSeed: 2011, count: 740 });
  const model = fitConditionalForward(rows, { kappa: 2 });
  assert.equal(model.method, 'conditional-forward-v012');
  assert.equal(model.selected.slice(0, 11).join(','), [...Array(11).keys()].join(','));
  assert.ok(model.selected.length >= 11 && model.selected.length <= 16);
  assert.ok(Number.isFinite(model.regularizedLoss));
  assert.ok(rows.every(row => Number.isFinite(model.predict(row.x, row.action))));
});

test('elastic-net alpha maximum and log grid are deterministic', () => {
  const rows = generateRows({ seed: 2002, mapSeed: 2012, count: 120 });
  const alphaMax = elasticNetAlphaMax(rows, 0.75);
  const grid = elasticNetAlphaGrid(alphaMax);
  assert.equal(grid.length, 20);
  assert.ok(Math.abs(grid[0] - alphaMax) < 1e-12);
  assert.ok(Math.abs(grid.at(-1) - alphaMax * 1e-3) < 1e-12);
  assert.deepEqual(grid, elasticNetAlphaGrid(alphaMax));
});

test('elastic-net agrees with the closed-form one-coordinate reference', () => {
  const rows = Array.from({ length: 40 }, (_, i) => {
    const z = (i - 19.5) / 20;
    return { x: [z, 0, 0, 0, 0, 0, 0, 0], action: [0, 0], y: 0.4 + 2 * z };
  });
  const rho = 1, alpha = 0.2;
  const model = fitElasticNet(rows, { rho, alpha });
  const standardization = standardizeTrainingRows(rows);
  const z = rows.map(row => (row.x[0] - standardization.means[0]) / standardization.scales[0]);
  const yMean = rows.reduce((sum, row) => sum + row.y, 0) / rows.length;
  const covariance = rows.reduce((sum, row, i) => sum + z[i] * (row.y - yMean), 0) / rows.length;
  const expected = Math.sign(covariance) * Math.max(0, Math.abs(covariance) - alpha * rho);
  assert.ok(Math.abs(model.coefficients[0] * standardization.scales[0] - expected) < 1e-7);
  assert.ok(model.converged);
  assert.ok(rows.every(row => Number.isFinite(model.predict(row.x, row.action))));
});

test('elastic-net standardisation is derived only from the supplied training rows', () => {
  const training = generateRows({ seed: 2003, mapSeed: 2013, count: 80 });
  const stats = standardizeTrainingRows(training);
  const model = fitElasticNet(training, { alpha: elasticNetAlphaMax(training, 0.5) * 0.1, rho: 0.5 });
  assert.deepEqual(model.standardization, stats);
  const changedValidation = [...training, { x: Array(8).fill(10000), action: [10000, -10000], y: 1e9 }];
  assert.deepEqual(standardizeTrainingRows(training), stats);
  assert.notDeepEqual(standardizeTrainingRows(changedValidation).means, stats.means);
});

test('zero-variance columns are excluded and all fitted outputs are finite', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    x: [i / 30, 0, 0, 0, 0, 0, 0, 0], action: [0, 0], y: i / 30
  }));
  const model = fitElasticNet(rows, { alpha: elasticNetAlphaMax(rows, 0.75) * 0.1, rho: 0.75 });
  // x[0] and its square vary; every other candidate column is constant.
  assert.equal(model.standardization.activeColumns.filter(Boolean).length, 2);
  assert.ok(model.coefficients.every(Number.isFinite));
  assert.ok(Number.isFinite(model.intercept));
});

test('statistics builder retains aggregates only, not observation rows', () => {
  const rows = generateRows({ seed: 2004, mapSeed: 2014, count: 50 });
  const stats = buildSufficientStatistics(rows);
  assert.equal(stats.n, 50);
  assert.equal(stats.gram.length, 64);
  assert.equal(stats.cross.length, 64);
  assert.equal(Object.hasOwn(stats, 'rows'), false);
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ClmV012SqliteStore } from '../src/clm-v012-sqlite-store.mjs';

test('both v0.1.2 models survive SQLite restart and continue learning without raw rows', () => {
  const rows = generateRows({ seed: 2005, mapSeed: 2015, count: 100 });
  const next = generateRows({ seed: 2006, mapSeed: 2015, count: 1 })[0];
  const probe = generateRows({ seed: 2007, mapSeed: 2015, count: 1 })[0];
  const models = [
    fitConditionalForward(rows, { kappa: 2 }),
    fitElasticNet(rows, { alpha: elasticNetAlphaMax(rows, 0.75) * 0.1, rho: 0.75 })
  ];
  for (let index = 0; index < models.length; index++) {
    const dir = mkdtempSync(join(tmpdir(), 'clm-v012-'));
    const path = join(dir, 'model.sqlite');
    try {
      const expected = models[index].predict(probe.x, probe.action);
      const writer = new ClmV012SqliteStore(path);
      writer.save(models[index]);
      writer.close();
      const reader = new ClmV012SqliteStore(path);
      const restored = reader.load();
      assert.equal(restored.predict(probe.x, probe.action), expected);
      assert.equal(restored.n, rows.length);
      const result = restored.observe(next.x, next.action, next.y);
      assert.ok(Number.isFinite(result.prediction));
      assert.equal(restored.n, rows.length + 1);
      assert.ok(Number.isFinite(restored.predict(probe.x, probe.action)));
      assert.equal(restored.toJSON().stats.n, rows.length + 1);
      assert.equal(Object.hasOwn(restored.toJSON(), 'rows'), false);
      reader.save(restored);
      reader.close();
      const finalReader = new ClmV012SqliteStore(path);
      const finalModel = finalReader.load();
      assert.equal(finalModel.n, rows.length + 1);
      assert.ok(Math.abs(finalModel.predict(probe.x, probe.action) - restored.predict(probe.x, probe.action)) < 1e-7);
      finalReader.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});


test('elastic-net convergence requires a small KKT residual', () => {
  const rows = generateRows({ seed: 2008, mapSeed: 2018, count: 260 });
  const rho = 0.75;
  const alpha = elasticNetAlphaMax(rows, rho) * 0.08;
  const model = fitElasticNet(rows, { alpha, rho });
  assert.equal(model.method, 'elastic-net-v013');
  assert.equal(model.converged, true);
  assert.ok(model.kktResidual <= 1e-7, `KKT residual was ${model.kktResidual}`);
  assert.ok(Number.isFinite(model.objective));
  assert.ok(Number.isFinite(model.maximumCoefficientChange));
});

test('warm-started alpha path agrees with cold-start objective and KKT solution', () => {
  const rows = generateRows({ seed: 2009, mapSeed: 2019, count: 300 });
  const rho = 0.75;
  const alphaMax = elasticNetAlphaMax(rows, rho);
  const high = fitElasticNet(rows, { alpha: alphaMax, rho });
  const warm = fitElasticNet(rows, {
    alpha: alphaMax * 0.1, rho,
    initialCoefficients: high.standardizedCoefficients,
    warmStartFromAlphaIndex: 0
  });
  const cold = fitElasticNet(rows, { alpha: alphaMax * 0.1, rho });
  assert.equal(warm.warmStarted, true);
  assert.equal(warm.warmStartFromAlphaIndex, 0);
  assert.ok(Math.abs(warm.objective - cold.objective) < 1e-8);
  assert.ok(warm.kktResidual <= 1e-7);
  assert.ok(cold.kktResidual <= 1e-7);
});

test('elastic-net non-convergence exposes structured solver diagnostics', () => {
  const rows = generateRows({ seed: 2010, mapSeed: 2020, count: 260 });
  const rho = 1;
  const alpha = elasticNetAlphaMax(rows, rho) * 1e-5;
  assert.throws(() => fitElasticNet(rows, { alpha, rho, maxIterations: 1 }), error => {
    assert.match(error.message, /did not converge/);
    assert.equal(error.diagnostics.rho, rho);
    assert.equal(error.diagnostics.alpha, alpha);
    assert.equal(error.diagnostics.iterations, 1);
    assert.ok(Number.isFinite(error.diagnostics.kktResidual));
    assert.ok(Number.isFinite(error.diagnostics.objective));
    assert.equal(error.diagnostics.warmStarted, false);
    return true;
  });
});

test('pure-Lasso solver remains KKT-valid with exact duplicate sensory columns', () => {
  const rows = Array.from({ length: 180 }, (_, i) => {
    const z = Math.sin((i + 1) * 0.19);
    return {
      x: [z, z, Math.cos(i * 0.13), Math.sin(i * 0.07), z * 0.5, 0, 0, 0],
      action: [Math.sin(i * 0.11), Math.cos(i * 0.17)],
      y: 0.3 + 1.4 * z + 0.15 * Math.cos(i * 0.13)
    };
  });
  const rho = 1;
  const alpha = elasticNetAlphaMax(rows, rho) * 0.04;
  const model = fitElasticNet(rows, { alpha, rho });
  assert.equal(model.converged, true);
  assert.ok(model.kktResidual <= 1e-7);
  assert.ok(Number.isFinite(model.objective));
  assert.ok(model.standardizedCoefficients.every(Number.isFinite));
});
