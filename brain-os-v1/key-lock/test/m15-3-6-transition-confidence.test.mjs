import test from 'node:test';
import assert from 'node:assert/strict';
import {
  betaQuantile, regularizedIncompleteBeta, DirichletTransitionEstimator,
  getTransitionOutcomeCategories, OTHER_OUTCOME_KEY, transitionOutcomeKey
} from '../src/m15-3-6-transition-confidence.mjs';

const context = { targetTile: '.', hasKey: false, action: 'right' };

function observeMany(estimator, count, outcome = { deltaX: 1, deltaY: 0, nextHasKey: false }) {
  for (let i = 0; i < count; i++) estimator.observe({ ...context, ...outcome });
}

test('M15.3.6A uses a context-specific exact outcome vocabulary plus a residual OTHER category', () => {
  const floor = getTransitionOutcomeCategories(context);
  assert.deepEqual(floor.map(item => item.key), ['1|0|0']);
  const wall = getTransitionOutcomeCategories({ targetTile: '#', hasKey: false, action: 'right' });
  assert.deepEqual(wall.map(item => item.key), ['0|0|0']);
  const lockedDoor = getTransitionOutcomeCategories({ targetTile: 'D', hasKey: false, action: 'up' });
  assert.deepEqual(lockedDoor.map(item => item.key), ['0|0|0']);
  const key = getTransitionOutcomeCategories({ targetTile: 'K', hasKey: false, action: 'right' });
  assert.deepEqual(key.map(item => item.key), ['1|0|1']);
  assert.ok(OTHER_OUTCOME_KEY);
});

test('M15.3.6A represents both blocked and successful conveyor pushes', () => {
  const categories = getTransitionOutcomeCategories({ targetTile: '>', hasKey: false, action: 'right' });
  assert.deepEqual(categories.map(item => item.key).sort(), ['1|0|0', '2|0|0', '2|0|1']);
  const fromAbove = getTransitionOutcomeCategories({ targetTile: '>', hasKey: true, action: 'down' });
  assert.deepEqual(fromAbove.map(item => item.key).sort(), ['0|1|1', '1|1|1']);
});

test('M15.3.6A rejects invalid and unknown contexts rather than inventing outcomes', () => {
  const estimator = new DirichletTransitionEstimator();
  assert.throws(() => estimator.estimate({ targetTile: '?', hasKey: false, action: 'right' }), /targetTile/);
  assert.throws(() => estimator.estimate({ targetTile: '.', hasKey: 0, action: 'right' }), /hasKey/);
  assert.throws(() => estimator.estimate({ targetTile: '.', hasKey: false, action: 'diagonal' }), /action/);
});

test('M15.3.6A posterior predictive probabilities sum to one', () => {
  const estimator = new DirichletTransitionEstimator();
  const estimate = estimator.estimate(context);
  const total = estimate.outcomeProbabilities.reduce((sum, item) => sum + item.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  assert.equal(estimate.support, 0);
  assert.equal(estimate.hasEvidence, false);
  assert.equal(estimate.canPredict, false);
  assert.equal(estimate.winnerIsOther, false);
});

test('M15.3.6A one agreeing observation remains uncertain because OTHER retains prior mass', () => {
  const estimator = new DirichletTransitionEstimator();
  observeMany(estimator, 1);
  const estimate = estimator.estimate(context);
  assert.equal(estimate.support, 1);
  assert.ok(Math.abs(estimate.predictiveProbability - 0.75) < 1e-12);
  assert.ok(estimate.posteriorLower95 < estimate.predictiveProbability);
  assert.ok(estimate.probabilityTrueOutcomeAtLeast95 < 0.95);
});

test('M15.3.6A agreeing evidence increases posterior predictive confidence', () => {
  const one = new DirichletTransitionEstimator();
  const five = new DirichletTransitionEstimator();
  const twenty = new DirichletTransitionEstimator();
  observeMany(one, 1);
  observeMany(five, 5);
  observeMany(twenty, 20);
  assert.ok(one.estimate(context).predictiveProbability < five.estimate(context).predictiveProbability);
  assert.ok(five.estimate(context).predictiveProbability < twenty.estimate(context).predictiveProbability);
  assert.ok(Math.abs(five.estimate(context).predictiveProbability - 5.5 / 6) < 1e-12);
  assert.ok(Math.abs(twenty.estimate(context).predictiveProbability - 20.5 / 21) < 1e-12);
});

test('M15.3.6A conflicting observations reduce confidence and preserve both outcomes', () => {
  const estimator = new DirichletTransitionEstimator();
  observeMany(estimator, 9);
  estimator.observe({ ...context, deltaX: 0, deltaY: 0, nextHasKey: false });
  const estimate = estimator.estimate(context);
  assert.equal(estimate.support, 10);
  assert.equal(estimator.getContextCounts(context)['1|0|0'], 9);
  assert.equal(estimator.getContextCounts(context)[OTHER_OUTCOME_KEY], 1);
  assert.equal(estimate.unexpectedCount, 1);
  assert.ok(Math.abs(estimate.predictiveProbability - 9.5 / 11) < 1e-12);
});

test('M15.3.6A novel outcome is retained as OTHER and flagged, not silently added to the vocabulary', () => {
  const estimator = new DirichletTransitionEstimator();
  const result = estimator.observe({ ...context, deltaX: 2, deltaY: 0, nextHasKey: false });
  const estimate = estimator.estimate(context);
  assert.equal(result.unexpected, true);
  assert.equal(estimate.unexpectedCount, 1);
  assert.equal(estimate.winnerIsOther, true);
  assert.equal(estimate.canPredict, false);
  assert.ok(estimate.otherProbability > 0);
});

test('M15.3.6A conveyor categories include exact displacement and key-state changes', () => {
  const estimator = new DirichletTransitionEstimator();
  estimator.observe({
    targetTile: '>', hasKey: false, action: 'right',
    deltaX: 2, deltaY: 0, nextHasKey: false
  });
  const estimate = estimator.estimate({ targetTile: '>', hasKey: false, action: 'right' });
  assert.equal(estimate.winnerOutcome.deltaX, 2);
  assert.equal(estimate.winnerOutcome.nextHasKey, false);
});

test('M15.3.6A posterior Beta CDF and quantile are numerically consistent', () => {
  for (const [a, b] of [[1.5, 0.5], [5.5, 0.5], [20.5, 0.5], [2.5, 3.5]]) {
    const q = betaQuantile(0.05, a, b);
    const cdf = regularizedIncompleteBeta(q, a, b);
    assert.ok(Math.abs(cdf - 0.05) < 1e-9, `CDF at quantile was ${cdf}`);
  }
});

test('M15.3.6A Beta CDF boundary and symmetry checks hold', () => {
  assert.equal(regularizedIncompleteBeta(0, 1, 1), 0);
  assert.equal(regularizedIncompleteBeta(1, 1, 1), 1);
  assert.ok(Math.abs(regularizedIncompleteBeta(0.5, 1, 1) - 0.5) < 1e-12);
  assert.ok(Math.abs(betaQuantile(0.5, 1, 1) - 0.5) < 1e-9);
});

test('M15.3.6A outcome keys require exact integer displacement and boolean key state', () => {
  assert.equal(transitionOutcomeKey({ deltaX: 2, deltaY: 0, nextHasKey: false }), '2|0|0');
  assert.throws(() => transitionOutcomeKey({ deltaX: 1.2, deltaY: 0, nextHasKey: false }), /integer/);
  assert.throws(() => transitionOutcomeKey({ deltaX: 1, deltaY: 0, nextHasKey: 0 }), /boolean/);
});

test('M15.3.6A validates positive finite prior strength', () => {
  assert.throws(() => new DirichletTransitionEstimator({ priorAlpha: 0 }), /priorAlpha/);
  assert.throws(() => new DirichletTransitionEstimator({ priorAlpha: -1 }), /priorAlpha/);
  assert.throws(() => new DirichletTransitionEstimator({ priorAlpha: NaN }), /priorAlpha/);
});
