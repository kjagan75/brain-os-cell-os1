import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NeuralLanguageBrain, tokenize } from '../src/language-brain.mjs';

function temporaryDb(t) {
  const directory = mkdtempSync(join(tmpdir(), 'brain-os-nle-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, 'language.sqlite');
}

test('tokenizer preserves Tamil Unicode tokens without a lexicon', () => {
  assert.deepEqual(tokenize('அகர முதல எழுத்தெல்லாம் ஆதி'), ['அகர', 'முதல', 'எழுத்தெல்லாம்', 'ஆதி']);
});

test('neurons learn an aligned token association and express it on a frozen probe', () => {
  const brain = new NeuralLanguageBrain();
  try {
    const before = brain.predictToken('மரம்');
    assert.equal(before.known, false);
    const trained = brain.trainAlignedPair('மரம்', 'tree', { repetitions: 8 });
    const after = brain.predictToken('மரம்');
    assert.ok(trained.weight > 1);
    assert.deepEqual(after.outputs.map((item) => item.token), ['tree']);
    const weight = brain.network.synapses[0].weight;
    brain.predictToken('மரம்');
    assert.equal(brain.network.synapses[0].weight, weight, 'frozen inference must not modify synapses');
  } finally {
    brain.close();
  }
});

test('unseen Thirukkural 1 tokens are not translated by memorised legacy resources', () => {
  const brain = new NeuralLanguageBrain();
  try {
    for (const [ta, en] of [['மரம்', 'tree'], ['நீர்', 'water'], ['வீடு', 'house'], ['பூ', 'flower']]) {
      brain.trainAlignedPair(ta, en);
    }
    const result = brain.probeSentence('அகர முதல எழுத்தெல்லாம் ஆதி பகவன் முதற்றே உலகு');
    assert.equal(result.length, 7);
    assert.ok(result.every((item) => !item.known && item.outputs.length === 0));
  } finally {
    brain.close();
  }
});

test('SQLite restart restores learned synapses and repeats the same prediction', (t) => {
  const dbPath = temporaryDb(t);
  const first = new NeuralLanguageBrain({ dbPath });
  first.trainAlignedPair('நீர்', 'water', { repetitions: 8 });
  const expected = first.predictToken('நீர்');
  const expectedWeight = first.network.synapses[0].weight;
  first.close();

  const restored = new NeuralLanguageBrain({ dbPath });
  try {
    assert.equal(restored.network.synapses[0].weight, expectedWeight);
    assert.deepEqual(restored.predictToken('நீர்'), expected);
    assert.equal(restored.summary().learnedPairs, 1);
  } finally {
    restored.close();
  }
});
