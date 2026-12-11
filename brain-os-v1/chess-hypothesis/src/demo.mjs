import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { ChessExperienceBrain } from './brain.mjs';

const dir = mkdtempSync(join(tmpdir(), 'brain-os-chess-'));
const dbPath = join(dir, 'chess.sqlite');
const openQueenFen = '4k3/8/8/8/8/8/8/R3K2q w - - 0 1';
const heldOutQueenFen = 'q3k3/8/8/8/8/8/8/4K2R w - - 0 1';

try {
  const brain = new ChessExperienceBrain({ dbPath, restore: false });
  const untrained = brain.evaluatePosition(openQueenFen);
  const games = brain.playGames({ games: 20, maxPlies: 48, epsilon: 0.35, seed: 20261211 });

  // Repeated controlled episodes teach the same primitive through reward,
  // while the held-out position changes the board location and rook square.
  const training = new Chess(openQueenFen);
  for (let i = 0; i < 80; i++) {
    const candidate = brain.chooseMove(training, { epsilon: 1, random: () => ((i * 37) % 101) / 101 });
    if (!candidate) break;
    const trial = new Chess(openQueenFen);
    const before = 0;
    trial.move({ from: candidate.move.from, to: candidate.move.to, promotion: candidate.move.promotion });
    const after = trial.board().flat().reduce((sum,p) => sum + (p ? (p.color === 'w' ? 1 : -1) * ({p:1,n:3,b:3,r:5,q:9,k:0}[p.type]) : 0), 0);
    brain.learn(openQueenFen, candidate.move.from + candidate.move.to, candidate.features, Math.max(-2, Math.min(2, (after - before) / 3)));
  }

  const trained = brain.evaluatePosition(heldOutQueenFen);
  const summary = brain.summary();
  brain.close();

  const restored = new ChessExperienceBrain({ dbPath, restore: true });
  const afterReload = restored.evaluatePosition(heldOutQueenFen);
  const report = {
    experiment: 'BRAIN-OS chess experience-learning hypothesis',
    architecture: 'legal chess environment + hybrid feature neurons + reward-modulated associations + SQLite memory',
    untrainedProbe: untrained,
    selfPlayGames: games.length,
    selfPlayPlies: games.reduce((n,g) => n + g.plies, 0),
    controlledTrainingEpisodes: 80,
    heldOutProbe: trained,
    restoredHeldOutProbe: afterReload,
    memory: summary,
    persistenceMatches: trained?.uci === afterReload?.uci,
    limitation: 'This is a small reward-learning benchmark with hand-specified board/action features, not autonomous chess understanding or AGI.'
  };
  console.log(JSON.stringify(report, null, 2));
  restored.close();
} finally {
  rmSync(dir, { recursive: true, force: true });
}
