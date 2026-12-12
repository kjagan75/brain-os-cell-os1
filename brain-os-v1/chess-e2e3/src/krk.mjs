import { DatabaseSync } from 'node:sqlite';
import { Chess } from './krk-rules.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sq = (name) => ({ f: name.charCodeAt(0) - 97, r: Number(name[1]) - 1 });
const dist = (a,b) => Math.abs(a.f-b.f)+Math.abs(a.r-b.r);

export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(1664525,s)+1013904223)>>>0; return s/4294967296; };
}
export function materialIsKrk(chess) {
  const pieces = chess.board().flat().filter(Boolean).map(p=>p.color+p.type).sort();
  return pieces.join(',') === 'bk,wk,wr';
}
function kingsAndRook(chess) {
  let wk, bk, rook;
  for(let r=0;r<8;r++) for(let f=0;f<8;f++) {
    const p=chess.board()[r][f]; if(!p) continue;
    const name=String.fromCharCode(97+f)+(r+1);
    if(p.color==='w'&&p.type==='k') wk=sq(name);
    if(p.color==='b'&&p.type==='k') bk=sq(name);
    if(p.color==='w'&&p.type==='r') rook=sq(name);
  }
  return {wk,bk,rook};
}
export function potential(chess) {
  const {wk,bk,rook}=kingsAndRook(chess);
  const edge=Math.min(bk.f,7-bk.f,bk.r,7-bk.r);
  const kingDistance=dist(wk,bk);
  const supported = kingDistance===1 ? -1 : -Math.abs(kingDistance-2)*0.25;
  const aligned = rook.f===bk.f || rook.r===bk.r ? 1 : 0;
  return (3-edge)*0.7 + supported + (chess.isCheck()?1.2:0) + aligned*0.15;
}
function actionFeatures(before, after, move) {
  const a=kingsAndRook(before), b=kingsAndRook(after);
  const edgeA=Math.min(a.bk.f,7-a.bk.f,a.bk.r,7-a.bk.r);
  const edgeB=Math.min(b.bk.f,7-b.bk.f,b.bk.r,7-b.bk.r);
  const dA=dist(a.wk,a.bk), dB=dist(b.wk,b.bk);
  return [
    1,
    after.isCheck()?1:0,
    edgeA-edgeB,
    Math.abs(dA-2)-Math.abs(dB-2),
    (b.rook.f===b.bk.f||b.rook.r===b.bk.r)?1:0,
    move.piece==='k'?1:0,
    move.piece==='r'?1:0,
    move.san?.includes('+')?1:0
  ];
}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);

export class KrkEnvironment {
  constructor(fen) {
    this.chess = new Chess(fen);
    if(!materialIsKrk(this.chess)) throw new Error('Position must contain exactly white king, white rook and black king');
    if(this.chess.isGameOver()) throw new Error('Position must be non-terminal');
  }
  legalMoves(color='w') {
    if(this.chess.turn()!==color) throw new Error('Requested side is not to move');
    return this.chess.moves({verbose:true});
  }
  play(move) {
    const legal=this.chess.moves({verbose:true});
    const match=legal.find(m=>m.from===move.from&&m.to===move.to&&(m.promotion??'')===(move.promotion??''));
    if(!match) throw new Error('Illegal move');
    return this.chess.move({from:match.from,to:match.to,promotion:match.promotion});
  }
  get result() {
    if(this.chess.isCheckmate()) return this.chess.turn()==='b'?'white-win':'black-win';
    if(this.chess.isDraw()) return 'draw';
    return null;
  }
  get fen() { return this.chess.fen(); }
}

export class ChessQBrain {
  constructor({dbPath=':memory:',restore=true,alpha=0.08,gamma=0.92}={}) {
    this.db=new DatabaseSync(dbPath); this.alpha=alpha; this.gamma=gamma;
    this.db.exec('CREATE TABLE IF NOT EXISTS q_weights (feature INTEGER PRIMARY KEY, weight REAL NOT NULL); CREATE TABLE IF NOT EXISTS episodes (id INTEGER PRIMARY KEY, fen TEXT NOT NULL, move_uci TEXT NOT NULL, reward REAL NOT NULL);');
    this.weights=Array(8).fill(0);\n    this.weightStatement=this.db.prepare('INSERT INTO q_weights(feature,weight) VALUES(?,?) ON CONFLICT(feature) DO UPDATE SET weight=excluded.weight');\n    this.experienceStatement=this.db.prepare('INSERT INTO episodes(fen,move_uci,reward) VALUES(?,?,?)');
    if(restore) for(const row of this.db.prepare('SELECT feature,weight FROM q_weights').all()) this.weights[row.feature]=row.weight;
  }
  score(features) { return dot(this.weights,features); }
  choose(chess,{epsilon=0,random=Math.random}={}) {
    const legal=chess.moves({verbose:true});
    if(!legal.length) return null;
    if(random()<epsilon) return legal[Math.floor(random()*legal.length)];
    let best=-Infinity,choices=[];
    for(const move of legal) {
      const after=new Chess(chess.fen()); after.move({from:move.from,to:move.to,promotion:move.promotion});
      const score=this.score(actionFeatures(chess,after,move));
      if(score>best+1e-10){best=score;choices=[move];}
      else if(Math.abs(score-best)<=1e-10) choices.push(move);
    }
    return choices[Math.floor(random()*choices.length)];
  }
  update(features,reward,nextMax=0,terminal=false) {
    const prediction=this.score(features);
    const target=reward+(terminal?0:this.gamma*nextMax);
    const error=target-prediction;
    for(let i=0;i<this.weights.length;i++) this.weights[i]=clamp(this.weights[i]+this.alpha*error*features[i],-20,20);
    const stmt=this.db.prepare('INSERT INTO q_weights(feature,weight) VALUES(?,?) ON CONFLICT(feature) DO UPDATE SET weight=excluded.weight');
    for(let i=0;i<this.weights.length;i++) stmt.run(i,this.weights[i]);
    return error;
  }
  learnFromFeedback(beforeFen, move, afterAgentFen, finalFen, reward) {
    if (!Number.isFinite(reward)) throw new TypeError('reward must be finite');
    const before = new Chess(beforeFen);
    const afterAgent = new Chess(afterAgentFen);
    const finalState = new Chess(finalFen);
    const selectedFeatures = actionFeatures(before, afterAgent, move);
    let nextMax = 0;
    if (!finalState.isGameOver() && finalState.turn() === 'w') {
      nextMax = Math.max(...finalState.moves({ verbose: true }).map(nextMove => {
        const next = new Chess(finalState.fen());
        next.move({ from: nextMove.from, to: nextMove.to });
        return this.score(actionFeatures(finalState, next, nextMove));
      }));
    }
    this.update(selectedFeatures, clamp(reward, -10, 10), nextMax, finalState.isGameOver());
    this.db.prepare('INSERT INTO episodes(fen, move_uci, reward) VALUES(?, ?, ?)')
      .run(beforeFen, move.from + move.to, clamp(reward, -10, 10));
  }
  train({positions,games=160,maxPlies=120,epsilon=0.25,seed=701}={}) {
    const random=seeded(seed), reports=[];
    for(let g=0;g<games;g++) {
      const env=new KrkEnvironment(positions[g%positions.length]);
      const c=env.chess; let plies=0,agentMoves=0;
      while(!c.isGameOver()&&plies<maxPlies) {
        if(c.turn()==='w') {
          const before=new Chess(c.fen()),oldPotential=potential(c);
          const move=this.choose(c,{epsilon,random}); if(!move) break;
          const features=actionFeatures(before,(()=>{const n=new Chess(before.fen());n.move({from:move.from,to:move.to});return n;})(),move);
          c.move({from:move.from,to:move.to}); plies++; agentMoves++;
          let reward=clamp((potential(c)-oldPotential)*2,-2,2);
          if(c.isCheckmate()) reward+=10;
          if(!c.isGameOver()) {
            const replies=c.moves({verbose:true});
            const reply=replies[Math.floor(random()*replies.length)];
            if(reply){c.move({from:reply.from,to:reply.to});plies++;}
          }
          if(c.isCheckmate()) reward+= c.turn()==='b'?10:-10;
          let nextMax=0;
          if(!c.isGameOver()&&c.turn()==='w') {
            nextMax=Math.max(...c.moves({verbose:true}).map(m=>{const n=new Chess(c.fen());n.move({from:m.from,to:m.to});return this.score(actionFeatures(c,n,m));}));
          }
          this.update(features,reward,nextMax,c.isGameOver());
          this.experienceStatement.run(before.fen(),move.from+move.to,reward);
        } else {
          const moves=c.moves({verbose:true}); if(!moves.length) break;
          const m=moves[Math.floor(random()*moves.length)]; c.move({from:m.from,to:m.to});plies++;
        }
      }
      reports.push({game:g+1,plies,agentMoves,result:env.result??'cutoff'});
    }
    return reports;
  }
  probe(fen,{random=()=>0.5}={}) {
    const c=new Chess(fen); const move=this.choose(c,{random});
    if(!move)return null;
    const after=new Chess(fen);after.move({from:move.from,to:move.to});
    return {uci:move.from+move.to,san:move.san,score:this.score(actionFeatures(c,after,move))};
  }
  summary() {
    return {weights:this.weights.map(v=>Number(v.toFixed(5))),storedEpisodes:Number(this.db.prepare('SELECT COUNT(*) n FROM episodes').get().n)};
  }
  close(){this.db.close();}
}

export function randomMove(chess,random) {
  const moves=chess.moves({verbose:true}); return moves[Math.floor(random()*moves.length)]??null;
}
export function heuristicMove(chess) {
  let best=-Infinity,chosen=null;
  for(const move of chess.moves({verbose:true})) {
    const next=new Chess(chess.fen());next.move({from:move.from,to:move.to});
    const score=potential(next);
    if(score>best){best=score;chosen=move;}
  }
  return chosen;
}
