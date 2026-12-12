import test from 'node:test';
import assert from 'node:assert/strict';
import { BalancedNeutralPlasticSynapse } from '../src/candidates/balanced-neutral-stdp.mjs';

test('balanced neutral STDP potentiates pre-before-post with exact trace decay', () => {
  const synapse = new BalancedNeutralPlasticSynapse('pre', 'post', { weight: 0.1, traceDecay: 0.8 });
  synapse.update(true, false);
  assert.equal(synapse.update(false, true), 0.14);
});

test('balanced neutral STDP depresses post-before-pre with exact trace decay', () => {
  const synapse = new BalancedNeutralPlasticSynapse('pre', 'post', { weight: 0.1, traceDecay: 0.8 });
  synapse.update(false, true);
  assert.ok(Math.abs(synapse.update(true, false) - 0.06) < 1e-12);
});

test('coincident events update both traces but leave weight unchanged', () => {
  const synapse = new BalancedNeutralPlasticSynapse('pre', 'post', { weight: 0.4, preTrace: 0.2, postTrace: 0.3 });
  assert.equal(synapse.update(true, true), 0.4);
  assert.ok(Math.abs(synapse.preTrace - 1.16) < 1e-12);
  assert.ok(Math.abs(synapse.postTrace - 1.24) < 1e-12);
});

test('candidate inherits weight clipping, finite state and serialization contract', () => {
  const synapse = new BalancedNeutralPlasticSynapse('pre', 'post', {
    weight: 0.9, minWeight: 0, maxWeight: 1, aPlus: 1, aMinus: 0, traceDecay: 0.9
  });
  synapse.update(true, false);
  assert.equal(synapse.update(false, true), 1);
  const state = synapse.toJSON();
  assert.equal(state.weight, 1);
  assert.equal(state.aPlus, 1);
  assert.equal(state.aMinus, 0);
  assert.throws(() => new BalancedNeutralPlasticSynapse('same', 'same'), /self-connections/);
});
