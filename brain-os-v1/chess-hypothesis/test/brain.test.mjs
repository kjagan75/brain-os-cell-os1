import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { ChessExperienceBrain } from '../src/brain.mjs';

const trainingFen = '4k3/8/8/8/8/8/8/R3K2q w - - 0 1';
const heldOutFen = 'q3k3/8/8/8/8/8/8/4K2R w - - 0 1';

test('brain only selects legal moves', () => {
  const brain = new ChessExperienceBrain();
  const chess = new Chess();
  const selected = brain.chooseMove(chess, { random: () => 0.2 });
  assert.ok(chess.moves().includes(selected.move.san));
  brain.close();
});

test('reward learning transfers a capture preference to a held-out board layout', () => {
  const brain = new ChessExperienceBrain({ learningRate: 0.2 });
  const chess = new Chess(trainingFen);
  const capture = chess.moves({ verbose: true }).find(m => m.captured === 'q');
  assert.ok(capture, 'training position must contain a legal queen capture');
  const features = brain.features(chess, capture);
  for (let i = 0; i < 30; i++) brain.learn(trainingFen, capture.from + capture.to, features, 2);
  const selected = brain.evaluatePosition(heldOutFen, { random: () => 0.5 });
  assert.equal(selected.uci, 'h1a1'.replace('h1a1','h1a8')); // queen is on a8 in the held-out position
  brain.close();
});

test('self-play games produce persisted experiences and valid plies', () => {
  const brain = new ChessExperienceBrain();
  const results = brain.playGames({ games: 3, maxPlies: 20, epsilon: 0.5, seed: 99 });
  assert.equal(results.length, 3);
  assert.ok(results.every(g => g.plies <= 20 && g.agentMoves > 0));
  assert.ok(brain.summary().experiences > 0);
  brain.close();
});

test('SQLite reload preserves learned associations', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brain-chess-test-'));
  const path = join(dir, 'memory.sqlite');
  try {
    let brain = new ChessExperienceBrain({ dbPath: path, restore: false });
    brain.learn(trainingFen, 'a1h1', ['capture:q', 'mover:r'], 2);
    const before = brain.evaluatePosition(heldOutFen)?.uci;
    brain.close();
    brain = new ChessExperienceBrain({ dbPath: path, restore: true });
    const after = brain.evaluatePosition(heldOutFen)?.uci;
    assert.equal(after, before);
    assert.ok(brain.summary().experiences === 1);
    brain.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
