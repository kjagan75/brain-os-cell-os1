// Learner-side compositional hypothesis search over observable transition records.
// The grammar is an explicit inductive bias: intercept, main effects, squares and pairwise
// state/action interactions. No evaluator labels or hidden mechanism fields are read.
const EPS=1e-10;
const clone=x=>JSON.parse(JSON.stringify(x));
function validateRows(rows){
 if(!Array.isArray(rows)||rows.length<12)throw new TypeError("at least 12 transition rows are required");
 const d=rows[0]?.state?.length,a=rows[0]?.action?.length,o=rows[0]?.nextState?.length;
 if(!Number.isInteger(d)||d<1||!Number.isInteger(a)||a<1||!Number.isInteger(o)||o<1)throw new TypeError("state, action and nextState must be non-empty numeric arrays");
 for(const [i,r] of rows.entries())if(!r||r.state?.length!==d||r.action?.length!==a||r.nextState?.length!==o||[...r.state,...r.action,...r.nextState].some(v=>!Number.isFinite(v)))throw new TypeError("malformed numeric transition at row "+i);
 return {stateSize:d,actionSize:a,outputSize:o};
}
function grammar(d,a,{includeSquares=true,includeInteractions=true}={}){
 const vars=[...Array.from({length:d},(_,i)=>({name:`s${i}`,kind:"state",i})),...Array.from({length:a},(_,i)=>({name:`a${i}`,kind:"action",i}))];
 const terms=[...vars.map(v=>({name:v.name,vars:[v],eval:r=>v.kind==="state"?r.state[v.i]:r.action[v.i]})),
  ...(includeSquares?vars.map(v=>({name:`${v.name}^2`,vars:[v],eval:r=>{const x=v.kind==="state"?r.state[v.i]:r.action[v.i];return x*x;}})):[])];
 if(includeInteractions)for(let i=0;i<vars.length;i++)for(let j=i+1;j<vars.length;j++){
  const x=vars[i],y=vars[j];terms.push({name:`${x.name}*${y.name}`,vars:[x,y],eval:r=>(x.kind==="state"?r.state[x.i]:r.action[x.i])*(y.kind==="state"?r.state[y.i]:r.action[y.i])});
 }
 return terms;
}
function solve(A,b){
 const n=b.length,m=A.map((r,i)=>[...r,b[i]]);
 for(let c=0;c<n;c++){
  let p=c;for(let r=c+1;r<n;r++)if(Math.abs(m[r][c])>Math.abs(m[p][c]))p=r;
  if(Math.abs(m[p][c])<EPS) return null;
  [m[c],m[p]]=[m[p],m[c]];
  const z=m[c][c];for(let j=c;j<=n;j++)m[c][j]/=z;
  for(let r=0;r<n;r++)if(r!==c){const f=m[r][c];for(let j=c;j<=n;j++)m[r][j]-=f*m[c][j];}
 }
 return m.map(r=>r[n]);
}
function fit(rows,terms,target){
 const X=rows.map(r=>[1,...terms.map(t=>t.eval(r))]),y=rows.map(r=>r.nextState[target]),p=X[0].length;
 const A=Array.from({length:p},()=>Array(p).fill(0)),b=Array(p).fill(0);
 for(let i=0;i<p;i++){for(let j=0;j<p;j++)for(let k=0;k<rows.length;k++)A[i][j]+=X[k][i]*X[k][j];for(let k=0;k<rows.length;k++)b[i]+=X[k][i]*y[k];}
 const coefficients=solve(A,b);if(!coefficients)return null;
 let rss=0;for(let k=0;k<rows.length;k++){const pred=X[k].reduce((s,v,i)=>s+v*coefficients[i],0);rss+=(y[k]-pred)**2;}
 const variance=Math.max(rss/rows.length,1e-14),bic=rows.length*Math.log(variance)+p*Math.log(rows.length);
 return {coefficients,rss,bic,variance};
}
export class CompositionalHypothesisGenerator{
 constructor({maxTerms=5,minBicImprovement=1e-6,includeSquares=true,includeInteractions=true}={}){
  if(!Number.isInteger(maxTerms)||maxTerms<1||!(minBicImprovement>=0)||typeof includeSquares!=="boolean"||typeof includeInteractions!=="boolean")throw new TypeError("invalid hypothesis search configuration");
  this.maxTerms=maxTerms;this.minBicImprovement=minBicImprovement;this.includeSquares=includeSquares;this.includeInteractions=includeInteractions;
 }
 propose(experiences){
  const shape=validateRows(experiences),terms=grammar(shape.stateSize,shape.actionSize,{includeSquares:this.includeSquares,includeInteractions:this.includeInteractions}),targets=[];
  for(let target=0;target<shape.outputSize;target++){
   let selected=[],current=fit(experiences,selected,target);
   const trace=[];
   for(let step=0;step<this.maxTerms;step++){
    const remaining=terms.filter(t=>!selected.some(s=>s.name===t.name));
    const ranked=remaining.map(term=>({term,fit:fit(experiences,[...selected,term],target)})).filter(x=>x.fit)
      .sort((x,y)=>x.fit.bic-y.fit.bic||x.term.name.localeCompare(y.term.name));
    const best=ranked[0];if(!best||current.bic-best.fit.bic<=this.minBicImprovement)break;
    selected=[...selected,best.term];current=best.fit;trace.push({term:best.term.name,bic:current.bic,improvement:trace.length?trace.at(-1).bic-current.bic:fit(experiences,[],target).bic-current.bic});
   }
   targets.push({target,terms:selected.map(t=>t.name),coefficients:current.coefficients,bic:current.bic,trainingRmse:Math.sqrt(current.rss/experiences.length),searchTrace:trace});
  }
  return {schemaVersion:1,grammarVersion:"numeric-polynomial-pairwise-v1",trainingCount:experiences.length,shape,targets,
   assumptions:["numeric state/action/nextState observations","candidate grammar limited to main effects, squares and pairwise products","BIC forward selection is a search heuristic, not proof of causal structure"],
   predict(state,action){if(state.length!==shape.stateSize||action.length!==shape.actionSize)throw new TypeError("prediction dimension mismatch");const row={state,action};return targets.map(t=>{let y=t.coefficients[0];for(let i=0;i<t.terms.length;i++){const term=terms.find(x=>x.name===t.terms[i]);y+=t.coefficients[i+1]*term.eval(row);}return y;});}
  };
 }
}
