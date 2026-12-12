import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BalancedNeutralHybridNeuronNetwork } from '../src/candidate-network.mjs';

function build(dbPath, restore = false) {
  const network = new BalancedNeutralHybridNeuronNetwork({ dbPath, restore });
  network.addNeuron('A', { threshold: 0.5, adaptationIncrement: 0, refractorySteps: 0 });
  network.addNeuron('B', { threshold: 0.5, adaptationIncrement: 0, refractorySteps: 0 });
  network.addNeuron('target', { threshold: 0.5, adaptationIncrement: 0, refractorySteps: 0 });
  network.connect('A', 'target', { weight: 0.1 });
  network.connect('B', 'target', { weight: 0.02 });
  return network;
}

test('candidate network reuses EHN-1 neurons and restores full SQLite state', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ehn2-network-'));
  const dbPath = join(directory, 'network.sqlite');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const uninterrupted = build(':memory:');
  const persisted = build(dbPath);
  const inputs = [
    { A: 1, B: 0, target: 0 },
    { A: 0, B: 0, target: 1 },
    { A: 0, B: 1, target: 0 },
    { A: 0, B: 0, target: 0 }
  ];
  for (let i = 0; i < 40; i += 1) {
    const input = inputs[i % inputs.length];
    uninterrupted.step(input);
    persisted.step(input);
  }
  persisted.close();

  const restored = new BalancedNeutralHybridNeuronNetwork({ dbPath, restore: true });
  try {
    assert.deepEqual(restored.save(), uninterrupted.save());
    for (let i = 0; i < 20; i += 1) {
      const input = inputs[(i + 1) % inputs.length];
      assert.deepEqual(restored.step(input), uninterrupted.step(input));
      assert.deepEqual(restored.save(), uninterrupted.save());
    }
  } finally {
    restored.close();
    uninterrupted.close();
  }
});

test('candidate network rejects an EHN-1 snapshot with a different synapse rule', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'ehn2-rule-'));
  const dbPath = join(directory, 'network.sqlite');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const network = build(dbPath);
  const snapshot = network.save();
  snapshot.synapseRule = 'ehn-1-stdp';
  network.db.prepare('UPDATE model_snapshots SET snapshot_json = ? WHERE id = 1').run(JSON.stringify(snapshot));
  network.db.close();
  assert.throws(() => new BalancedNeutralHybridNeuronNetwork({ dbPath, restore: true }), /does not contain/);
});
