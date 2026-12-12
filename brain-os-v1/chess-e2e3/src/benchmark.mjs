import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Chess } from './krk-rules.mjs';
import { ChessQBrain,KrkEnvironment,potential,randomMove,heuristicMove,seeded } from './krk.mjs';

const TRAIN=[
 '7k/8/8/8/8/8/8/R3K3 w - - 0 1',
 '8/7k/8/8/8/8/8/R3K3 w - - 0 1',
 '8/8/7k/8/8/8/8/R3K3 w - - 0 1',
 '8/8/8/7k/8/8/8/R3K3 w - - 0 1'
];
const HELD=[
 '6k1/8/8/8/8/8/8/1R1K4 w - - 0 1',
 '8/8/7k/8/8/8/8/2R1K3 w - - 0 1',
 '8/8/8/6k1/8/8/8/R2K4 w - - 0 1',
 '8/8/8/8/8/5k2/8/R3K3 w - - 0 1'
];
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const dir=mkdtempSync(join(tmpdir(),'brain-os-krk-bench-'));
const started=performance.now();
try{
 const db=join(dir,'learner.sqlite');
 const brain=new ChessQBrain({dbPath:db,restore:false});
 const training=brain.train({positions:TRAIN,games:160,maxPlies:100,epsilon:0.3,seed:20261212});
 const trained=[],untrained=[],randomScores=[],heuristicScores=[];
 const untrainedBrain=new ChessQBrain({dbPath:':memory:',restore:false});
 for(let i=0;i<HELD.length;i++){
   const c=new Chess(HELD[i]),base=potential(c);
   const apply=(m)=>{const n=new Chess(c.fen());n.move({from:m.from,to:m.to});return potential(n)-base;};
   const m=brain.choose(c,{random:()=>0.5});
   const u=untrainedBrain.choose(c,{random:()=>0.5});
   trained.push(apply(m));untrained.push(apply(u));
   randomScores.push(apply(randomMove(c,seeded(500+i))));
   heuristicScores.push(apply(heuristicMove(c)));
 }
 const before=brain.summary();
 const probeBefore=HELD.map(f=>brain.probe(f));
 brain.close();
 const restored=new ChessQBrain({dbPath:db,restore:true});
 const probeAfter=HELD.map(f=>restored.probe(f));
 const exactRecovery=JSON.stringify(probeBefore)===JSON.stringify(probeAfter);
 const legalChecks=HELD.every((fen,i)=>new Chess(fen).moves().includes(probeAfter[i].san));
 const results={
  experiment:'BRAIN-OS E2E-3 K+R vs K online learning',
  protocol:'K+R vs K only; legal moves via the dedicated K+R vs K rules implementation; learner chooses white moves; random legal black opponent; held-out positions not used for updates',
  training:{games:training.length,agentMoves:training.reduce((s,g)=>s+g.agentMoves,0),plies:training.reduce((s,g)=>s+g.plies,0),whiteWins:training.filter(g=>g.result==='white-win').length,draws:training.filter(g=>g.result==='draw').length,blackWins:training.filter(g=>g.result==='black-win').length,cutoffs:training.filter(g=>g.result==='cutoff').length},
  heldOut:{positions:HELD.length,trainedMeanPotentialDelta:mean(trained),untrainedMeanPotentialDelta:mean(untrained),randomLegalMeanPotentialDelta:mean(randomScores),heuristicMeanPotentialDelta:mean(heuristicScores),trainedDeltas:trained,untrainedDeltas:untrained,randomLegalDeltas:randomScores,heuristicDeltas:heuristicScores,legalSelections:legalChecks},
  persistence:{storedExperiences:before.storedEpisodes,weights:before.weights,exactHeldOutProbeRecovery:exactRecovery},
  runtime:{elapsedMs:Number((performance.now()-started).toFixed(2)),node:process.version},
  acceptance:{legalMovesAndHeldOutProbes:legalChecks,exactSqliteRecovery:exactRecovery,trainedBeatsUntrained:mean(trained)>mean(untrained),trainedBeatsRandom:mean(trained)>mean(randomScores),trainedBeatsHeuristic:mean(trained)>mean(heuristicScores)},
  interpretation:'A failed comparative threshold is a scientific failure, not a software failure. This experiment measures shaped one-move endgame progress and experience persistence; it does not claim checkmate competence or general chess strength.'
 };
 console.log(JSON.stringify(results,null,2));
 restored.close();untrainedBrain.close();
 if(!legalChecks||!exactRecovery)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
