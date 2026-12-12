import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Chess } from '../src/krk-rules.mjs';
import { ChessQBrain,KrkEnvironment,materialIsKrk,seeded } from '../src/krk.mjs';

const FEN='7k/8/8/8/8/8/8/R3K3 w - - 0 1';
const BAD='7k/8/8/8/8/8/8/4K3 w - - 0 1';

test('environment accepts K+R vs K and rejects missing rook',()=>{
  assert.equal(materialIsKrk(new Chess(FEN)),true);
  assert.throws(()=>new KrkEnvironment(BAD),/exactly white king, white rook and black king/);
});
test('environment rejects illegal moves and exposes legal moves',()=>{
  const e=new KrkEnvironment(FEN);
  const legal=e.legalMoves('w');
  assert.ok(legal.length>0);
  assert.throws(()=>e.play({from:'a1',to:'h2'}),/Illegal move/);
  assert.ok(e.play(legal[0]));
});
test('learner training produces experience and chooses a legal move',()=>{
  const brain=new ChessQBrain();
  const games=brain.train({positions:[FEN],games:8,maxPlies:40,epsilon:0.4,seed:17});
  assert.equal(games.length,8);
  assert.ok(brain.summary().storedEpisodes>0);
  const c=new Chess(FEN),move=brain.choose(c,{random:()=>0.4});
  assert.ok(c.moves().includes(move.san));
  brain.close();
});
test('SQLite reload reproduces all learned weights and held-out probe',()=>{
  const dir=mkdtempSync(join(tmpdir(),'brain-os-krk-')),db=join(dir,'memory.sqlite');
  try{
    let b=new ChessQBrain({dbPath:db,restore:false});
    b.train({positions:[FEN],games:4,maxPlies:30,epsilon:0.5,seed:22});
    const weights=b.summary().weights,probe=b.probe(FEN);b.close();
    b=new ChessQBrain({dbPath:db,restore:true});
    assert.deepEqual(b.summary().weights,weights);
    assert.deepEqual(b.probe(FEN),probe);
    b.close();
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('seeded random stream is repeatable',()=>{
  const a=seeded(99),b=seeded(99);
  assert.deepEqual(Array.from({length:5},a),Array.from({length:5},b));
});

test('rook checkmate is detected by the K+R rules environment',()=>{
  const mate=new Chess('R6k/8/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(mate.isCheck(),true);
  assert.equal(mate.isCheckmate(),true);
  assert.deepEqual(mate.moves({verbose:true}),[]);
});
test('black king cannot move onto a rook-controlled rank',()=>{
  const c=new Chess('R7/7k/8/8/8/8/8/4K3 b - - 0 1');
  assert.equal(c.moves({verbose:true}).some(m=>m.from==='h7'&&m.to==='h8'),false);
});
test('capturing an undefended rook ends in a king-versus-king draw',()=>{
  const c=new Chess('8/8/8/8/8/8/8/Rk2K3 b - - 0 1');
  assert.equal(c.moves({verbose:true}).some(m=>m.from==='b1'&&m.to==='a1'),true);
  c.move({from:'b1',to:'a1'});
  assert.equal(c.isDraw(),true);
});

test('interactive feedback updates and persists the learner',()=>{
  const brain=new ChessQBrain();
  const before=new Chess(FEN),move=brain.choose(before,{random:()=>0.5});
  const after=new Chess(FEN);after.move({from:move.from,to:move.to});
  brain.learnFromFeedback(FEN,move,after.fen(),after.fen(),0.75);
  assert.equal(brain.summary().storedExperiences,1);
  assert.ok(brain.summary().weights.some(weight=>weight!==0));
  brain.close();
});
