import { DatabaseSync } from 'node:sqlite';
import { Chess } from 'chess.js';
import { HybridNeuron } from '../../ehn-1/src/engine.mjs';

const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function material(chess, color) {
  let total = 0;
  for (const row of chess.board()) for (const p of row) {
    if (p && p.color === color) total += PIECE_VALUE[p.type];
    else if (p) total -= PIECE_VALUE[p.type];
  }
  return total;
}

function seeded(seed = 17) {
  let x = seed >>> 0;
  return () => { x = (1664525 * x + 1013904223) >>> 0; return x / 4294967296; };
}

export class ChessExperienceBrain {
  constructor({ dbPath = ':memory:', restore = true, learningRate = 0.12 } = {}) {
    this.db = new DatabaseSync(dbPath);
    this.learningRate = learningRate;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS feature_weights(feature TEXT PRIMARY KEY, weight REAL NOT NULL, updates INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS experiences(id INTEGER PRIMARY KEY, fen TEXT NOT NULL, move_uci TEXT NOT NULL, features_json TEXT NOT NULL, reward REAL NOT NULL);
    `);
    this.weights = new Map();
    if (restore) {
      for (const row of this.db.prepare('SELECT feature, weight FROM feature_weights').all()) this.weights.set(row.feature, row.weight);
    }
  }

  features(chess, move) {
    const mover = chess.get(move.from)?.type ?? 'unknown';
    const file = 'abcdefgh'.indexOf(move.to[0]);
    const rank = Number(move.to[1]);
    const zone = (file >= 2 && file <= 5 && rank >= 3 && rank <= 6) ? 'center' : 'edge';
    return [
      `mover:${mover}`,
      `destination-zone:${zone}`,
      `destination-file:${move.to[0]}`,
      `capture:${move.captured ?? 'none'}`,
      `promotion:${move.promotion ?? 'none'}`,
      `check:${move.san?.includes('+') || move.san?.includes('#') ? 'yes' : 'no'}`,
      `castle:${move.flags?.includes('k') || move.flags?.includes('q') ? 'yes' : 'no'}`
    ];
  }

  activate(features) {
    let score = 0;
    for (const feature of features) {
      // A fresh hybrid cell makes each feature's response reproducible;
      // learned persistence lives in the feature-to-choice association weight.
      const cell = new HybridNeuron(feature, { threshold: 1, leak: 0.8, adaptationIncrement: 0, refractorySteps: 0 });
      if (cell.step(2)) score += this.weights.get(feature) ?? 0;
    }
    return score;
  }

  chooseMove(chess, { epsilon = 0, random = Math.random } = {}) {
    const candidates = chess.moves({ verbose: true }).map(move => ({
      move,
      features: this.features(chess, move)
    }));
    if (!candidates.length) return null;
    if (random() < epsilon) return candidates[Math.floor(random() * candidates.length)];
    let best = -Infinity, ties = [];
    for (const candidate of candidates) {
      const score = this.activate(candidate.features);
      if (score > best + 1e-12) { best = score; ties = [candidate]; }
      else if (Math.abs(score - best) <= 1e-12) ties.push(candidate);
    }
    return ties[Math.floor(random() * ties.length)];
  }

  learn(fen, moveUci, features, reward) {
    if (!Number.isFinite(reward)) throw new TypeError('reward must be finite');
    const boundedReward = clamp(reward, -10, 10);
    for (const feature of new Set(features)) {
      const next = clamp((this.weights.get(feature) ?? 0) + this.learningRate * boundedReward, -5, 5);
      this.weights.set(feature, next);
      this.db.prepare(`INSERT INTO feature_weights(feature, weight, updates) VALUES(?, ?, 1)
        ON CONFLICT(feature) DO UPDATE SET weight=excluded.weight, updates=feature_weights.updates+1`).run(feature, next);
    }
    this.db.prepare('INSERT INTO experiences(fen, move_uci, features_json, reward) VALUES(?, ?, ?, ?)')
      .run(fen, moveUci, JSON.stringify(features), boundedReward);
  }

  playGames({ games = 12, maxPlies = 60, epsilon = 0.25, seed = 41 } = {}) {
    const random = seeded(seed);
    const results = [];
    for (let gameNo = 0; gameNo < games; gameNo++) {
      const chess = new Chess();
      let agentMoves = 0;
      while (!chess.isGameOver() && chess.history().length < maxPlies) {
        if (chess.turn() === 'w') {
          const beforeFen = chess.fen();
          const before = material(chess, 'w');
          const selected = this.chooseMove(chess, { epsilon, random });
          if (!selected) break;
          chess.move({ from: selected.move.from, to: selected.move.to, promotion: selected.move.promotion });
          agentMoves++;
          if (!chess.isGameOver()) {
            const replies = chess.moves({ verbose: true });
            const reply = replies[Math.floor(random() * replies.length)];
            if (reply) chess.move({ from: reply.from, to: reply.to, promotion: reply.promotion });
          }
          const after = material(chess, 'w');
          let reward = clamp((after - before) / 3, -2, 2);
          if (chess.isCheckmate()) reward += chess.turn() === 'b' ? 3 : -3;
          this.learn(beforeFen, selected.move.from + selected.move.to + (selected.move.promotion ?? ''), selected.features, reward);
        } else {
          const replies = chess.moves({ verbose: true });
          const reply = replies[Math.floor(random() * replies.length)];
          if (!reply) break;
          chess.move({ from: reply.from, to: reply.to, promotion: reply.promotion });
        }
      }
      results.push({ game: gameNo + 1, plies: chess.history().length, agentMoves, result: chess.isCheckmate() ? (chess.turn() === 'b' ? 'white-win' : 'black-win') : chess.isDraw() ? 'draw' : 'cutoff' });
    }
    return results;
  }

  evaluatePosition(fen, { color = 'w', random = () => 0.5 } = {}) {
    const chess = new Chess(fen);
    if (chess.turn() !== color) throw new Error('FEN side to move must match evaluation color');
    const selected = this.chooseMove(chess, { epsilon: 0, random });
    return selected ? { uci: selected.move.from + selected.move.to + (selected.move.promotion ?? ''), san: selected.move.san, features: selected.features, score: this.activate(selected.features) } : null;
  }

  summary() {
    return {
      learnedFeatures: this.weights.size,
      experiences: Number(this.db.prepare('SELECT COUNT(*) AS n FROM experiences').get().n),
      topWeights: [...this.weights.entries()].sort((a,b) => b[1]-a[1]).slice(0,12).map(([feature,weight]) => ({feature,weight:Number(weight.toFixed(4))}))
    };
  }

  close() { this.db.close(); }
}

export { material, seeded };
