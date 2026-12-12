import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BalancedNeutralPlasticSynapse } from '../src/candidates/balanced-neutral-stdp.mjs';
import { BalancedNeutralSynapseStore } from '../src/candidate-synapse-store.mjs';

test('SQLite restart restores candidate weight, traces and next-update behaviour', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ehn2-candidate-'));
  const dbPath = join(directory, 'candidate.sqlite');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const original = new BalancedNeutralPlasticSynapse('pre', 'post', { weight: 0.3 });
  original.update(true, false);
  original.update(false, true);
  original.update(true, true);
  const expectedSnapshot = original.toJSON();

  const firstStore = new BalancedNeutralSynapseStore(dbPath);
  firstStore.save(original);
  firstStore.close();

  const secondStore = new BalancedNeutralSynapseStore(dbPath);
  try {
    const restored = secondStore.load();
    assert.deepEqual(restored.toJSON(), expectedSnapshot);
    const expected = new BalancedNeutralPlasticSynapse('pre', 'post', expectedSnapshot);
    const events = [[false, true], [true, false], [true, true], [false, false], [true, false]];
    for (const [pre, post] of events) {
      assert.equal(restored.update(pre, post), expected.update(pre, post));
      assert.deepEqual(restored.toJSON(), expected.toJSON());
    }
  } finally {
    secondStore.close();
  }
});
