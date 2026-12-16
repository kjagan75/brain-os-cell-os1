import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEQUENTIAL_EVIDENCE_SCHEMA, DirichletCategoricalPredictor, categoricalLogLikelihoodRatio, mixturePredictiveProbabilities,
  transitionLogLikelihoodRatio, CusumAccumulator, BayesianOnlineChangePoint,
  createSequentialEvidenceState, exactOneSidedBinomialUpper95, equalExposureWindowAuc
} from '../src/m15-3-6g1e2-5-7-sequential-evidence.mjs';

const categories = ['expected', 'degraded', 'hazard'];

test('schema and immutable model configuration are explicit', () => {
  const state = createSequentialEvidenceState({ categories, nullProbabilities: [.8,.15,.05], alternativeProbabilities: [.5,.3,.2] });
  assert.equal(SEQUENTIAL_EVIDENCE_SCHEMA, 'm15.3.6g1e2-5-7-v1');
  assert.deepEqual(state.categories, categories);
  assert.throws(() => { state.categories[0] = 'mutated'; }, TypeError);
});

test('Dirichlet predictive model uses positive priors and updates only after scoring', () => {
  const p = new DirichletCategoricalPredictor({ categories, prior:[1,1,1] });
  assert.deepEqual(p.predict(), [1/3,1/3,1/3]);
  const first = p.observe('hazard');
  assert.ok(Math.abs(first.probability - 1/3) < 1e-12);
  assert.ok(Math.abs(p.predict()[2] - .5) < 1e-12);
  assert.equal(p.snapshot().steps,1);
  p.reset();
  assert.deepEqual(p.predict(), [1/3,1/3,1/3]);
});

test('likelihood ratio has correct sign and is zero for identical hypotheses', () => {
  const h0 = [.8,.15,.05], h1 = [.5,.3,.2];
  assert.ok(categoricalLogLikelihoodRatio({ observation:'hazard', categories, nullProbabilities:h0, alternativeProbabilities:h1 }) > 0);
  assert.ok(categoricalLogLikelihoodRatio({ observation:'expected', categories, nullProbabilities:h0, alternativeProbabilities:h1 }) < 0);
  assert.equal(categoricalLogLikelihoodRatio({ observation:'degraded', categories, nullProbabilities:h0, alternativeProbabilities:h0 }), 0);
});

test('missingness is an explicit evidence channel, not silently mapped to a category', () => {
  const value = categoricalLogLikelihoodRatio({ observation:null, categories, nullProbabilities:[.8,.15,.05], alternativeProbabilities:[.5,.3,.2], missingLogRatio:Math.log(2) });
  assert.ok(Math.abs(value - Math.log(2)) < 1e-12);
  assert.throws(() => categoricalLogLikelihoodRatio({ observation:'unknown', categories, nullProbabilities:[.8,.15,.05], alternativeProbabilities:[.5,.3,.2] }), /unknown observation/);
});

test('mixture predictive probabilities are normalized weighted mixtures', () => {
  const p = mixturePredictiveProbabilities([[.8,.15,.05],[.5,.3,.2]],[.25,.75]);
  assert.deepEqual(p.map(x => Number(x.toFixed(8))), [.575,.2625,.1625]);
  assert.ok(Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-12);
  assert.throws(() => mixturePredictiveProbabilities([[.8,.15,.05],[.5,.3,.2]],[.2,.2]), /sum to one/);
});

test('transition likelihood ratio detects changed order with unchanged marginal categories', () => {
  const nullTransitions = [[.8,.15,.05],[.2,.7,.1],[.2,.2,.6]];
  const altTransitions = [[.4,.3,.3],[.4,.3,.3],[.4,.3,.3]];
  const v = transitionLogLikelihoodRatio({ previousObservation:'expected', observation:'hazard', categories, nullInitial:[.8,.15,.05], alternativeInitial:[.8,.15,.05], nullTransitions, alternativeTransitions:altTransitions });
  assert.ok(v > 0);
  assert.equal(transitionLogLikelihoodRatio({ previousObservation:null, observation:'expected', categories, nullInitial:[.8,.15,.05], alternativeInitial:[.8,.15,.05], nullTransitions, alternativeTransitions:altTransitions }), 0);
  assert.ok(Number.isFinite(transitionLogLikelihoodRatio({ previousObservation:'expected', observation:null, categories, nullInitial:[.8,.15,.05], alternativeInitial:[.8,.15,.05], nullTransitions, alternativeTransitions:altTransitions, missingLogRatio:-.2 })));
});

test('CUSUM accumulates sustained evidence and resets after negative evidence', () => {
  const c = new CusumAccumulator({ allowance:.1 });
  assert.equal(c.update(.5), .4);
  assert.equal(c.update(.5), .8);
  assert.equal(c.update(-2), 0);
  assert.deepEqual(c.snapshot(), { value:0, steps:3, allowance:.1 });
  c.reset();
  assert.deepEqual(c.snapshot(), { value:0, steps:0, allowance:.1 });
});

test('BOCPD posterior remains normalized and reacts to a sustained distribution change', () => {
  const b = new BayesianOnlineChangePoint({ categories, prior:[1,1,1], hazard:.02, maxRunLength:64 });
  const probabilities = [];
  for (let i=0;i<30;i++) probabilities.push(b.update('expected').changeProbability);
  for (let i=0;i<8;i++) probabilities.push(b.update('hazard').changeProbability);
  assert.ok(b.snapshot().posterior.every(Number.isFinite));
  assert.ok(Math.abs(b.snapshot().posterior.reduce((a,x)=>a+x,0)-1)<1e-10);
  assert.ok(probabilities.slice(-8).some(x => x > .02));
  assert.equal(b.steps,38);
  b.reset();
  assert.equal(b.steps,0);
  assert.deepEqual(b.snapshot().posterior,[1]);
});

test('BOCPD run-length truncation preserves normalized posterior mass', () => {
  const b = new BayesianOnlineChangePoint({ categories, hazard:.01, maxRunLength:8 });
  let result;
  for (let i=0;i<30;i++) result = b.update(categories[i%3]);
  assert.equal(result.truncated,true);
  assert.equal(b.snapshot().posterior.length,8);
  assert.ok(Math.abs(b.snapshot().posterior.reduce((a,x)=>a+x,0)-1)<1e-10);
});

test('exact stationary false-alarm upper bound is conservative for zero events', () => {
  const upper = exactOneSidedBinomialUpper95(0,64);
  assert.ok(Math.abs(upper - (1 - Math.pow(.05,1/64))) < 1e-10);
  assert.ok(upper > .045 && upper < .05);
  assert.equal(exactOneSidedBinomialUpper95(64,64),1);
});

test('equal-exposure AUC rejects unequal windows and returns deterministic cluster interval', () => {
  assert.throws(() => equalExposureWindowAuc({ stationaryWindows:[[1,2]], eventWindows:[[1,2,3]] }), /identical positive exposure/);
  const args = { stationaryWindows:[[0,1],[0,2],[0,1]], eventWindows:[[2,3],[3,4],[1,3]], bootstrapReplicates:200, seed:4 };
  const a = equalExposureWindowAuc(args), b = equalExposureWindowAuc(args);
  assert.deepEqual(a,b);
  assert.equal(a.exposureLength,2);
  assert.equal(a.pairing,'unpaired; common random numbers are not assumed');
  assert.ok(a.lower95 <= a.estimate && a.estimate <= a.upper95);
});

test('invalid probabilities, accumulator inputs and BOCPD configuration are rejected', () => {
  assert.throws(() => categoricalLogLikelihoodRatio({ observation:'expected', categories, nullProbabilities:[.8,.2,0], alternativeProbabilities:[.5,.3,.2] }));
  assert.throws(() => new CusumAccumulator({ allowance:-1 }));
  assert.throws(() => new BayesianOnlineChangePoint({ categories, hazard:1 }));
  assert.throws(() => createSequentialEvidenceState({ categories, nullProbabilities:[.8,.15,.05], alternativeProbabilities:[.5,.3,.2], cusumAllowance:-.1 }));
});
