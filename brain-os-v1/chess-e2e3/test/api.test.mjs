import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createChessApi } from '../src/api.mjs';

test('authenticated API creates game, rejects illegal move and plays OS reply', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'brain-os-api-'));
  const server = createChessApi({ apiKey: 'test-secret-that-is-long-enough-123', dbPath: join(dir, 'api.sqlite') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const headers = { authorization: 'Bearer test-secret-that-is-long-enough-123', 'content-type': 'application/json' };
  try {
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + '/api/game/new', { method: 'POST' })).status, 401);
    const created = await fetch(base + '/api/game/new', { method: 'POST', headers });
    assert.equal(created.status, 201);
    const game = await created.json();
    assert.equal(game.turn, 'b');
    assert.ok(game.legalMoves.length > 0);
    const illegal = await fetch(base + '/api/game/' + game.gameId + '/move', { method: 'POST', headers, body: JSON.stringify({ from: 'h8', to: 'h6' }) });
    assert.equal(illegal.status, 422);
    const legalMove = game.legalMoves[0];
    const moved = await fetch(base + '/api/game/' + game.gameId + '/move', { method: 'POST', headers, body: JSON.stringify({ from: legalMove.from, to: legalMove.to }) });
    assert.equal(moved.status, 200);
    const next = await moved.json();
    assert.equal(next.turn, 'b');
    assert.ok(next.lastBrainMove);
    assert.ok(next.learner.storedEpisodes >= 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});
