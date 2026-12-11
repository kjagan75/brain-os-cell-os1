import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BrainOS } from '../src/brain.mjs';

function temporaryDatabase(t) {
  const directory = mkdtempSync(join(tmpdir(), 'brain-os-v1-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, 'brain.sqlite');
}

test('discovers unlabeled prototypes and learns recurring transitions', (t) => {
  const dbPath = temporaryDatabase(t);
  const brain = new BrainOS({ dbPath, noveltyThreshold: 1.0 });

  const states = [
    [0.0, 0.0],
    [5.0, 0.0],
    [0.0, 5.0]
  ];

  try {
    for (let run = 0; run < 4; run += 1) {
      for (let step = 0; step < 18; step += 1) {
        const state = states[step % states.length];
        const offset = run * 0.001 + step * 0.0001;
        brain.observe({
          sequenceId: 'run-' + run,
          step,
          features: [state[0] + offset, state[1] - offset]
        });
      }
    }

    const result = brain.summary();
    assert.equal(result.experiences, 72);
    assert.equal(result.concepts.length, 3);
    assert.equal(result.transitions, 3);
    assert.ok(result.predictions.total > 0);
    assert.ok(result.predictions.accuracy >= 0.9);
  } finally {
    brain.close();
  }
});

test('retains learned concepts and transitions after restart', (t) => {
  const dbPath = temporaryDatabase(t);
  const first = new BrainOS({ dbPath, noveltyThreshold: 1.0 });

  try {
    const states = [[0, 0], [5, 0], [0, 5]];
    for (let step = 0; step < 9; step += 1) {
      first.observe({
        sequenceId: 'persist',
        step,
        features: states[step % states.length]
      });
    }
  } finally {
    first.close();
  }

  const second = new BrainOS({ dbPath, noveltyThreshold: 1.0 });
  try {
    const result = second.summary();
    assert.equal(result.experiences, 9);
    assert.equal(result.concepts.length, 3);
    assert.equal(result.transitions, 3);
  } finally {
    second.close();
  }
});

test('rejects inconsistent feature dimensions without corrupting state', (t) => {
  const dbPath = temporaryDatabase(t);
  const brain = new BrainOS({ dbPath });

  try {
    brain.observe({ sequenceId: 'shape', step: 0, features: [1, 2] });
    assert.throws(
      () => brain.observe({ sequenceId: 'shape', step: 1, features: [1, 2, 3] }),
      /Feature dimension changed/
    );
    assert.equal(brain.summary().experiences, 1);
  } finally {
    brain.close();
  }
});

test('rejects duplicate or decreasing steps', (t) => {
  const dbPath = temporaryDatabase(t);
  const brain = new BrainOS({ dbPath });

  try {
    brain.observe({ sequenceId: 'ordered', step: 2, features: [1, 2] });
    assert.throws(
      () => brain.observe({ sequenceId: 'ordered', step: 2, features: [1, 2] }),
      /step must increase/
    );
    assert.equal(brain.summary().experiences, 1);
  } finally {
    brain.close();
  }
});
