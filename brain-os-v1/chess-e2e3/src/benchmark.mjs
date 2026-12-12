import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Chess } from './krk-rules.mjs';
import { ChessQBrain, potential, randomMove, heuristicMove, seeded } from './krk.mjs';

export const TRAIN = [
  '7k/8/8/8/8/8/8/R3K3 w - - 0 1',
  '8/7k/8/8/8/8/8/R3K3 w - - 0 1',
  '8/8/7k/8/8/8/8/R3K3 w - - 0 1',
  '8/8/8/7k/8/8/8/R3K3 w - - 0 1'
];
export const HELD = [
  '6k1/8/8/8/8/8/8/1R1K4 w - - 0 1',
  '8/8/7k/8/8/8/8/2R1K3 w - - 0 1',
  '8/8/8/6k1/8/8/8/R2K4 w - - 0 1',
  '8/8/8/8/8/5k2/8/R3K3 w - - 0 1'
];
const mean = a => a.reduce((s,x)=>s+x,0)/a.length;
const seeds = Array.from({length:20},(_,i)=>20261213+i);
const root = mkdtempSync(join(tmpdir(),'brain-os-krk-confirm-'));
const started = performance.now();
const perSeed = [];
try {
  for (const seed of seeds) {
    const dbPath = join(root, `seed-${seed}.sqlite`);
    const brain = new ChessQBrain({dbPath,restore:false});
    const games = brain.train({positions:TRAIN,games:32,maxPlies:100,epsilon:0.3,seed});
    const untrained = new ChessQBrain();
    const trainedDelta=[], untrainedDelta=[], randomDelta=[], heuristicDelta=[];
    const probesBefore=[];
    let legal = true;
    for (let i=0;i<HELD.length;i++) {
      const c = new Chess(HELD[i]), base = potential(c);
      const delta = move => { const n=new Chess(c.fen()); n.move({from:move.from,to:move.to}); return potential(n)-base; };
      const m = brain.choose(c,{random:()=>0.5});
      const u = untrained.choose(c,{random:()=>0.5});
      trainedDelta.push(delta(m)); untrainedDelta.push(delta(u));
      randomDelta.push(delta(randomMove(c,seeded(seed*31+i))));
      heuristicDelta.push(delta(heuristicMove(c)));
      legal = legal && c.moves().includes(m.san);
      probesBefore.push(brain.probe(HELD[i]));
    }
    const summary=brain.summary();
    brain.close();
    const restored=new ChessQBrain({dbPath,restore:true});
    const probesAfter=HELD.map(fen=>restored.probe(fen));
    const exact=JSON.stringify(probesBefore)===JSON.stringify(probesAfter);
    restored.close(); untrained.close();
    perSeed.push({
      seed,games:games.length,agentMoves:games.reduce((s,g)=>s+g.agentMoves,0),
      whiteWins:games.filter(g=>g.result==='white-win').length,
      draws:games.filter(g=>g.result==='draw').length,
      blackWins:games.filter(g=>g.result==='black-win').length,
      cutoffs:games.filter(g=>g.result==='cutoff').length,
      trainedMean:mean(trainedDelta),untrainedMean:mean(untrainedDelta),
      randomMean:mean(randomDelta),heuristicMean:mean(heuristicDelta),
      trainedDelta,untrainedDelta,randomDelta,heuristicDelta,
      storedExperiences:summary.storedEpisodes,legal,exactSqliteRecovery:exact
    });
  }
  const aggregate = key => mean(perSeed.map(row=>row[key]));
  const allLegal=perSeed.every(row=>row.legal), allExact=perSeed.every(row=>row.exactSqliteRecovery);
  const trainedBeatsUntrained=aggregate('trainedMean')>aggregate('untrainedMean');
  const trainedBeatsRandom=aggregate('trainedMean')>aggregate('randomMean');
  const result={
    experiment:'BRAIN-OS E2E-3 K+R vs K',
    protocol:'Frozen 20-seed evaluation; dedicated K+R vs K rules; learner controls White; seeded random-legal Black opponent; held-out positions receive no learning updates.',
    configuration:{seeds,gamesPerSeed:32,maxPlies:100,epsilon:0.3,trainingPositions:TRAIN,heldOutPositions:HELD},
    aggregate:{trainedMeanPotentialDelta:aggregate('trainedMean'),untrainedMeanPotentialDelta:aggregate('untrainedMean'),randomLegalMeanPotentialDelta:aggregate('randomMean'),heuristicMeanPotentialDelta:aggregate('heuristicMean'),totalGames:perSeed.reduce((s,r)=>s+r.games,0),totalAgentMoves:perSeed.reduce((s,r)=>s+r.agentMoves,0),storedExperiences:perSeed.reduce((s,r)=>s+r.storedExperiences,0),legalSelectionsAllSeeds:allLegal,exactSqliteRecoveryAllSeeds:allExact},
    acceptance:{allMovesLegal:allLegal,exactSqliteRecoveryAllSeeds:allExact,trainedBeatsUntrained,trainedBeatsRandom,scientificPass:allLegal&&allExact&&trainedBeatsUntrained&&trainedBeatsRandom},
    runtime:{elapsedMs:Number((performance.now()-started).toFixed(2)),node:process.version},
    perSeed,
    interpretation:'Primary metric is one-move change in a hand-designed endgame potential, not win rate or checkmate distance. The supplied features and reward shaping are hand-designed. Report heuristic comparison independently; this does not establish full chess competence or AGI.'
  };
  console.log(JSON.stringify(result,null,2));
  if(!allLegal||!allExact) process.exitCode=1;
} finally { rmSync(root,{recursive:true,force:true}); }
