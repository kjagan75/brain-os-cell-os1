import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { ChessQBrain, KrkEnvironment, potential } from './krk.mjs';

const START = process.argv[2] ?? '7k/8/8/8/8/8/8/R3K3 w - - 0 1';
const DB = process.argv[3] ?? 'brain-os-krk-memory.sqlite';
const env = new KrkEnvironment(START);
const brain = new ChessQBrain({ dbPath: DB, restore: true });
const rl = createInterface({ input: stdin, output: stdout });
const render = () => {
  const board = env.chess.board();
  const symbol = p => !p ? '.' : p.color === 'w' ? p.type.toUpperCase() : p.type;
  console.log('\n  a b c d e f g h');
  for (let r=0;r<8;r++) console.log((8-r)+' '+board[r].map(symbol).join(' ')+' '+(8-r));
  console.log('  a b c d e f g h');
  console.log('FEN:', env.fen);
};
let turns = 0;
console.log('BRAIN-OS K+R vs K — you control the black king; BRAIN-OS controls White.');
console.log('Enter a black move as from-to, for example h8-h7. Type quit to stop.');
console.log('This is a constrained endgame experiment, not a chess engine.');
try {
  while (!env.chess.isGameOver() && turns < 100) {
    render();
    if (env.chess.turn() === 'w') {
      const beforeFen = env.fen;
      const beforePotential = potential(env.chess);
      const move = brain.choose(env.chess);
      if (!move) break;
      env.play(move);
      console.log('BRAIN-OS:', move.san, '('+move.from+move.to+')');
      const afterAgentFen = env.fen;
      if (env.chess.isGameOver()) {
        brain.learnFromFeedback(beforeFen, move, afterAgentFen, env.fen, 10);
        break;
      }
      const legal = env.legalMoves('b');
      let chosen;
      while (!chosen) {
        console.log('Your legal moves:', legal.map(m=>m.from+'-'+m.to).join(' '));
        const answer = (await rl.question('Your black-king move: ')).trim().toLowerCase();
        if (answer === 'quit') { turns = 100; break; }
        const match = answer.match(/^([a-h][1-8])-?([a-h][1-8])$/);
        if (!match) { console.log('Use a move such as h8-h7.'); continue; }
        chosen = legal.find(m=>m.from===match[1]&&m.to===match[2]);
        if (!chosen) console.log('That move is not legal. Try one from the list.');
      }
      if (turns >= 100) break;\n      env.play(chosen);
      turns++;
      const reward = env.result === 'white-win' ? 10 :
        env.result === 'draw' ? -3 :
        Math.max(-2,Math.min(2,(potential(env.chess)-beforePotential)*2));
      brain.learnFromFeedback(beforeFen, move, afterAgentFen, env.fen, reward);
      console.log('Feedback recorded:', reward.toFixed(3));
    }
  }
  render();
  console.log('Game result:', env.result ?? 'move limit reached');
  console.log('Saved learner memory:', brain.summary());
} finally {
  rl.close();
  brain.close();
}
