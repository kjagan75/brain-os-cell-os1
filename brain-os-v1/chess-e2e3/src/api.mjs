import { createServer } from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Chess } from './krk-rules.mjs';
import { ChessQBrain, KrkEnvironment, potential } from './krk.mjs';

const START = '7k/8/8/8/8/8/8/R3K3 b - - 0 1';
const sessions = new Map();

function sameSecret(a, b) {
  const x = Buffer.from(a ?? ''), y = Buffer.from(b ?? '');
  return x.length === y.length && timingSafeEqual(x, y);
}
function send(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}
function snapshot(session) {
  const chess = session.env.chess;
  const terminal = chess.isGameOver();
  return {
    gameId: session.id,
    fen: session.env.fen,
    board: chess.board(),
    turn: chess.turn(),
    legalMoves: terminal || chess.turn() !== 'b' ? [] : session.env.legalMoves('b'),
    history: chess.history(),
    result: session.env.result ?? (terminal ? 'draw' : null),
    lastBrainMove: session.lastBrainMove,
    learner: session.brain.summary()
  };
}

export function createChessApi({ apiKey, dbPath = 'brain-os-krk-memory.sqlite' }) {
  if (!apiKey || apiKey.length < 24) throw new Error('BRAIN_OS_API_KEY must be at least 24 characters');
  const brain = new ChessQBrain({ dbPath, restore: true });
  const server = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'authorization,content-type');
    res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true, service: 'BRAIN-OS E2E-3 Chess API' });
    if (!sameSecret(req.headers.authorization?.replace(/^Bearer\s+/i, ''), apiKey)) return send(res, 401, { error: 'Unauthorized. Set the API key in the chess page.' });
    try {
      if (req.method === 'POST' && url.pathname === '/api/game/new') {
        const id = randomUUID();
        const session = { id, env: new KrkEnvironment(START), brain, lastBrainMove: null, pending: null };
        sessions.set(id, session);
        return send(res, 201, snapshot(session));
      }
      const match = url.pathname.match(/^\/api\/game\/([0-9a-f-]+)\/move$/i);
      if (req.method === 'POST' && match) {
        const session = sessions.get(match[1]);
        if (!session) return send(res, 404, { error: 'Game not found. Start a new game.' });
        let raw = '';
        for await (const chunk of req) { raw += chunk; if (raw.length > 4096) return send(res, 413, { error: 'Request too large' }); }
        const body = JSON.parse(raw || '{}');
        if (typeof body.from !== 'string' || typeof body.to !== 'string') return send(res, 400, { error: 'Move must contain from and to squares.' });
        const chess = session.env.chess;
        if (chess.turn() !== 'b' || chess.isGameOver()) return send(res, 409, { error: 'It is not your turn or the game has ended.' });
        const humanMove = session.env.legalMoves('b').find(m => m.from === body.from && m.to === body.to);
        if (!humanMove) return send(res, 422, { error: 'Illegal black-king move.' });
        session.env.play(humanMove);
        const humanFinalFen = session.env.fen;
        if (session.pending) {
          const reward = session.env.result === 'draw' ? -3 :
            Math.max(-2, Math.min(2, (potential(session.env.chess) - session.pending.beforePotential) * 2));
          session.brain.learnFromFeedback(session.pending.beforeFen, session.pending.move,
            session.pending.afterAgentFen, humanFinalFen, reward);
          session.pending = null;
        }
        if (!session.env.chess.isGameOver()) {
          const beforeFen = session.env.fen;
          const before = new Chess(beforeFen);
          const beforePotential = potential(before);
          const move = session.brain.choose(before);
          if (!move) return send(res, 409, { error: 'BRAIN-OS has no legal move.' });
          session.env.play(move);
          const afterAgentFen = session.env.fen;
          session.lastBrainMove = { from: move.from, to: move.to, san: move.san };
          session.pending = { beforeFen, beforePotential, move, afterAgentFen };
          if (session.env.chess.isCheckmate()) {
            session.brain.learnFromFeedback(beforeFen, move, afterAgentFen, afterAgentFen, 10);
            session.pending = null;
          }
        }
        return send(res, 200, snapshot(session));
      }
      return send(res, 404, { error: 'Endpoint not found.' });
    } catch (error) {
      const status = /Illegal move|Invalid FEN|Position must/.test(error.message) ? 422 : 400;
      return send(res, status, { error: error.message || 'Request failed.' });
    }
  });
  server.on('close', () => brain.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const apiKey = process.env.BRAIN_OS_API_KEY;
  if (!apiKey || apiKey.length < 24) {
    console.error('Set BRAIN_OS_API_KEY to a random secret of at least 24 characters.');
    process.exit(1);
  }
  const port = Number(process.env.PORT || 3000);
  const server = createChessApi({ apiKey, dbPath: process.env.BRAIN_OS_DB || 'brain-os-krk-memory.sqlite' });
  server.listen(port, '0.0.0.0', () => console.log(`BRAIN-OS Chess API listening on 0.0.0.0:${port}`));
}
