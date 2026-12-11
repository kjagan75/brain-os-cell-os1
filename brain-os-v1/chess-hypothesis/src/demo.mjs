import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { ChessExperienceBrain, material } from './brain.mjs';

const dir = mkdtempSync(join(tmpdir(), 'brain-os-chess-'));
const dbPath = join(dir, 'chess.sqlite');
const trainingFen = 'q3k3/8/8/8/8/8/8/R3K3 w - - 0 1';
const heldOutFen = '4k2q/8/8/8/8/8/8/4K2R w - - 0 1';

try {
  const brain = new ChessExperienceBrain({ dbPath, restore: false });
  // Baseline is measured on the exact held-out position before any learning.
  const untrainedHeldOut = brain.evaluatePosition(heldOutFen, { random: () => 0 });
  const games = brain.playGames({ games: 20, maxPlies: 48, epsilon: 0.35, seed: 20261211 });

  // Controlled experience: explore legal actions, then reward the material
  // consequence. The held-out test changes both rook and queen squares.
  const training = new Chess(trainingFen);
  for (let i = 0; i < 80; i++) {
    const candidate = brain.chooseMove(training, { epsilon: 1, random: () => ((i * 37) % 101) / 101 });
    if (!candidate) break;
    const trial = new Chess(trainingFen);
    const before = material(trial, 'w');
    trial.move({ from: candidate.move.from, to: candidate.move.to, promotion: candidate.move.promotion });
    if (!trial.isGameOver()) {
      const replies = trial.moves({ verbose: true });
      const reply = replies[(i * 13) % replies.length];
      if (reply) trial.move({ from: reply.from, to: reply.to, promotion: reply.promotion });
    }
    const after = material(trial, 'w');
    brain.learn(trainingFen, candidate.move.from + candidate.move.to, candidate.features, Math.max(-2, Math.min(2, (after - before) / 3)));
  }

  const trainedHeldOut = brain.evaluatePosition(heldOutFen, { random: () => 0.5 });
  const summary = brain.summary();
  brain.close();

  const restored = new ChessExperienceBrain({ dbPath, restore: true });
  const afterReload = restored.evaluatePosition(heldOutFen, { random: () => 0.5 });
  const heldOutCaptureSelected = trainedHeldOut?.features.includes('capture:q') ?? false;
  const persistenceMatches = trainedHeldOut?.uci === afterReload?.uci;
  const report = {
    experiment: 'BRAIN-OS chess experience-learning hypothesis',
    architecture: 'legal chess environment + hybrid feature neurons + reward-modulated associations + SQLite memory',
    untrainedHeldOutProbe: untrainedHeldOut,
    selfPlayGames: games.length,
    selfPlayPlies: games.reduce((n,g) => n + g.plies, 0),
    controlledTrainingEpisodes: 80,
    trainedHeldOutProbe: trainedHeldOut,
    restoredHeldOutProbe: afterReload,
    heldOutCaptureSelected,
    memory: summary,
    persistenceMatches,
    pass: heldOutCaptureSelected && persistenceMatches,
    limitation: 'This is a small reward-learning benchmark with hand-specified board/action features, not autonomous chess understanding or AGI.'
  };
  console.log(JSON.stringify(report, null, 2));
  restored.close();
  if (!report.pass) process.exitCode = 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
