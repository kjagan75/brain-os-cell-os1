const FILES='abcdefgh';
const inside=(f,r)=>f>=0&&f<8&&r>=0&&r<8;
const name=(f,r)=>FILES[f]+(r+1);
const coords=s=>({f:FILES.indexOf(s[0]),r:Number(s[1])-1});
const cloneBoard=b=>b.map(p=>p?{...p}:null);

export class Chess {
  constructor(fen='7k/8/8/8/8/8/8/R3K3 w - - 0 1') {
    const parts=fen.split(' '); if(parts.length<2) throw new Error('Invalid FEN');
    this._board=Array(64).fill(null);
    const rows=parts[0].split('/');
    if(rows.length!==8) throw new Error('Invalid FEN board');
    rows.forEach((row,ri)=>{let f=0;for(const ch of row){if(/[1-8]/.test(ch)){f+=Number(ch);continue;}const type=ch.toLowerCase();if(!'kr'.includes(type)) throw new Error('This environment supports only kings and one rook');const r=7-ri;if(!inside(f,r))throw new Error('Invalid FEN rank');this._board[r*8+f]={type,color:ch===ch.toUpperCase()?'w':'b'};f++;}if(f!==8)throw new Error('Invalid FEN rank width');});
    this._turn=parts[1];if(!['w','b'].includes(this._turn))throw new Error('Invalid FEN side to move');
    this._fullmove=Number(parts[5]??1);this._halfmove=Number(parts[4]??0);this._history=[];
    const pieces=this._board.filter(Boolean);if((pieces.length!==2&&pieces.length!==3)||!this._board.some(p=>p?.type==='k'&&p.color==='w')||!this._board.some(p=>p?.type==='k'&&p.color==='b')||pieces.some(p=>p.type==='r'&&p.color!=='w')||(pieces.length===3&&!this._board.some(p=>p?.type==='r'&&p.color==='w'))) throw new Error('Expected kings and at most one white rook');
  }
  get boardState(){return this._board;}
  board(){return Array.from({length:8},(_,i)=>this._board.slice((7-i)*8,(8-i)*8).map(p=>p?{...p}:null));}
  turn(){return this._turn;}
  history(){return [...this._history];}
  fen(){let rows=[];for(let r=7;r>=0;r--){let row='',empty=0;for(let f=0;f<8;f++){const p=this._board[r*8+f];if(!p){empty++;continue;}if(empty){row+=empty;empty=0;}row+=p.color==='w'?p.type.toUpperCase():p.type;}if(empty)row+=empty;rows.push(row);}return rows.join('/')+' '+this._turn+' - - '+this._halfmove+' '+this._fullmove;}
  kingSquare(color,b=this._board){return b.findIndex(p=>p?.type==='k'&&p.color===color);}
  attacked(target,byColor,b=this._board){
    const tf=target%8,tr=Math.floor(target/8);
    for(let i=0;i<64;i++){const p=b[i];if(!p||p.color!==byColor)continue;const f=i%8,r=Math.floor(i/8);
      if(p.type==='k'&&Math.max(Math.abs(tf-f),Math.abs(tr-r))===1)return true;
      if(p.type==='r'&&(tf===f||tr===r)){const df=Math.sign(tf-f),dr=Math.sign(tr-r);let x=f+df,y=r+dr,clear=true;while(x!==tf||y!==tr){if(b[y*8+x]){clear=false;break;}x+=df;y+=dr;}if(clear)return true;}
    }return false;
  }
  isCheck(){const k=this.kingSquare(this._turn);return this.attacked(k,this._turn==='w'?'b':'w');}
  pseudoMoves(color,b=this._board){
    const out=[];
    for(let i=0;i<64;i++){const p=b[i];if(!p||p.color!==color)continue;const f=i%8,r=Math.floor(i/8);
      const add=(tf,tr)=>{if(!inside(tf,tr))return false;const j=tr*8+tf,q=b[j];if(q?.color===color||q?.type==='k')return false;out.push({from:name(f,r),to:name(tf,tr),piece:p.type,color,flags:q?'c':'n',captured:q?.type});return !q;};
      if(p.type==='k'){for(let df=-1;df<=1;df++)for(let dr=-1;dr<=1;dr++)if(df||dr)add(f+df,r+dr);}
      else {for(const [df,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){let x=f+df,y=r+dr;while(inside(x,y)){const q=b[y*8+x];if(q?.color===color||q?.type==='k')break;out.push({from:name(f,r),to:name(x,y),piece:'r',color,flags:q?'c':'n',captured:q?.type});if(q)break;x+=df;y+=dr;}}}
    }return out;
  }
  legalMoves(color=this._turn,b=this._board){
    return this.pseudoMoves(color,b).filter(m=>{const next=cloneBoard(b),a=coords(m.from),z=coords(m.to);next[z.r*8+z.f]=next[a.r*8+a.f];next[a.r*8+a.f]=null;const k=this.kingSquare(color,next);return !this.attacked(k,color==='w'?'b':'w',next);});
  }
  moves({verbose=false}={}){const list=this.legalMoves();return verbose?list.map(m=>this.withSan(m)):list.map(m=>this.withSan(m).san);}
  withSan(m){const a=coords(m.to),base=(m.piece==='k'?'K':'R')+m.to;const next=cloneBoard(this._board),from=coords(m.from);next[a.r*8+a.f]=next[from.r*8+from.f];next[from.r*8+from.f]=null;const enemy=this._turn==='w'?'b':'w',king=this.kingSquare(enemy,next);const check=this.attacked(king,this._turn,next);const reply=this.legalMoves(enemy,next);return {...m,san:base+(check?(reply.length?'+' :'#'):'')};}
  move(input){
    const m=typeof input==='string'?this.moves({verbose:true}).find(x=>x.san===input):this.legalMoves().find(x=>x.from===input.from&&x.to===input.to);
    if(!m)throw new Error('Illegal move');
    const a=coords(m.from),z=coords(m.to);this._board[z.r*8+z.f]=this._board[a.r*8+a.f];this._board[a.r*8+a.f]=null;
    this._history.push(m.san??m.from+m.to);if(this._turn==='b')this._fullmove++;this._halfmove++;this._turn=this._turn==='w'?'b':'w';return m;
  }
  isCheckmate(){return this.isCheck()&&this.legalMoves().length===0;}
  isDraw(){return !this._board.some(p=>p?.type==='r')||(!this.isCheck()&&this.legalMoves().length===0);}
  isGameOver(){return this.isCheckmate()||this.isDraw()||this._halfmove>=100;}
}
