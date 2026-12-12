import { candidateFeatures } from './representation-discovery.mjs';

const P=63, BASE_COUNT=11;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const finite=a=>a.every(Number.isFinite);
const soft=(v,t)=>Math.sign(v)*Math.max(0,Math.abs(v)-t);
const cloneStats=s=>({n:s.n,gram:s.gram.map(r=>r.slice()),cross:s.cross.slice(),sumX:s.sumX.slice(),ySum:s.ySum,y2:s.y2});
function assertRows(rows) {
  if(!Array.isArray(rows)||!rows.length) throw new Error('rows must be non-empty');
  for(const r of rows) if(!Array.isArray(r.x)||r.x.length!==8||!Array.isArray(r.action)||r.action.length!==2||!Number.isFinite(r.y)) throw new Error('invalid observation row');
}
function standardize(rows) {
  const values=rows.map(r=>candidateFeatures(r.x,r.action).slice(1));
  const means=Array(P).fill(0),scales=Array(P).fill(0);
  for(const x of values) for(let j=0;j<P;j++) means[j]+=x[j]/rows.length;
  for(const x of values) for(let j=0;j<P;j++) scales[j]+=(x[j]-means[j])**2/rows.length;
  for(let j=0;j<P;j++) {scales[j]=Math.sqrt(scales[j]);}
  const activeColumns=scales.map(v=>v>1e-12);
  for(let j=0;j<P;j++) if(!activeColumns[j]) scales[j]=1;
  return {means,scales,activeColumns};
}
function standardFeatures(x,action,std) {
  const raw=candidateFeatures(x,action).slice(1);
  return raw.map((v,j)=>std.activeColumns[j]?(v-std.means[j])/std.scales[j]:0);
}
function add(stats,x,y) {
  stats.n++;stats.ySum+=y;stats.y2+=y*y;
  for(let i=0;i<P;i++) {
    stats.sumX[i]+=x[i];stats.cross[i]+=x[i]*y;
    for(let j=0;j<=i;j++) {stats.gram[i][j]+=x[i]*x[j];if(i!==j)stats.gram[j][i]=stats.gram[i][j];}
  }
}
function emptyStats(){return {n:0,gram:Array.from({length:P},()=>Array(P).fill(0)),cross:Array(P).fill(0),sumX:Array(P).fill(0),ySum:0,y2:0};}
function centered(stats) {
  const n=stats.n,yMean=stats.ySum/n,G=Array.from({length:P},()=>Array(P).fill(0)),c=Array(P).fill(0);
  for(let i=0;i<P;i++){c[i]=stats.cross[i]-stats.sumX[i]*yMean;for(let j=0;j<P;j++)G[i][j]=stats.gram[i][j]-stats.sumX[i]*stats.sumX[j]/n;}
  return {n,yMean,G,c,sy:stats.y2-stats.ySum*stats.ySum/n};
}
function kkt(G,c,beta,n,alpha,rho,active,eps) {
  const v=Array(P).fill(0),l1=alpha*rho,l2=alpha*(1-rho);
  for(let j=0;j<P;j++) if(active[j]) {
    let g=-c[j];for(let k=0;k<P;k++)g+=G[j][k]*beta[k];g=g/n+l2*beta[j];
    v[j]=Math.abs(beta[j])>eps?Math.abs(g+l1*Math.sign(beta[j])):Math.max(0,Math.abs(g)-l1);
  }
  return v;
}
function objective(G,c,sy,beta,n,alpha,rho) {
  let q=0;for(let i=0;i<P;i++)q+=beta[i]*dot(G[i],beta);
  return Math.max(0,sy-2*dot(beta,c)+q)/(2*n)+alpha*rho*beta.reduce((s,v)=>s+Math.abs(v),0)+.5*alpha*(1-rho)*dot(beta,beta);
}
function fitFromStats(stats,std,options,initialCoefficients=null,warmStartFromAlphaIndex=null) {
  const {alpha,rho,tolerance=1e-7,kktTolerance=1e-7,maxIterations=20000,coefficientTolerance=1e-8,zeroCoefficientEpsilon=1e-10,order='cyclic'}=options;
  const s=centered(stats),{n,G,c,sy,yMean}=s;
  const beta=initialCoefficients==null?Array(P).fill(0):initialCoefficients.slice();
  if(beta.length!==P||!finite(beta))throw new Error('active-set warm start must contain 63 finite coefficients');
  const active=new Set(beta.map((v,j)=>Math.abs(v)>zeroCoefficientEpsilon&&std.activeColumns[j]?j:-1).filter(j=>j>=0));
  let iterations=0,maximumChange=Infinity,violations=Array(P).fill(Infinity),converged=false;
  let coordinateUpdates=0,fullKktScans=0,activeSetAdditions=0;
  for(;iterations<maxIterations;iterations++) {
    maximumChange=0;
    const updateCoordinate=j=>{
      const old=beta[j];let partial=c[j];
      for(let k=0;k<P;k++)if(k!==j)partial-=G[j][k]*beta[k];
      const next=soft(partial/n,alpha*rho)/(G[j][j]/n+alpha*(1-rho));
      beta[j]=next;maximumChange=Math.max(maximumChange,Math.abs(next-old));coordinateUpdates++;
      return next-old;
    };
    if(order==='cyclic') {
      for(const j of [...active].sort((a,b)=>a-b)) updateCoordinate(j);
    } else {
      const pending=new Set(active),l2=alpha*(1-rho);
      const gradient=Array(P).fill(0);
      for(let i=0;i<P;i++){let g=-c[i];for(let j=0;j<P;j++)g+=G[i][j]*beta[j];gradient[i]=g/n+l2*beta[i];}
      while(pending.size) {
        let chosen=-1,best=-Infinity;
        for(const j of pending) {
          const violation=Math.abs(beta[j])>zeroCoefficientEpsilon
            ?Math.abs(gradient[j]+alpha*rho*Math.sign(beta[j]))
            :Math.max(0,Math.abs(gradient[j])-alpha*rho);
          if(violation>best||(violation===best&&(chosen<0||j<chosen))){best=violation;chosen=j;}
        }
        const old=beta[chosen];
        const denominator=G[chosen][chosen]/n+l2;
        const next=soft(beta[chosen]-gradient[chosen]/denominator,alpha*rho/denominator);
        const delta=next-old;beta[chosen]=next;
        maximumChange=Math.max(maximumChange,Math.abs(delta));coordinateUpdates++;
        for(let i=0;i<P;i++)gradient[i]+=G[i][chosen]*delta/n+(i===chosen?l2*delta:0);
        pending.delete(chosen);
      }
    }
    violations=kkt(G,c,beta,n,alpha,rho,std.activeColumns,zeroCoefficientEpsilon);fullKktScans++;
    for(let j=0;j<P;j++)if(!active.has(j)&&violations[j]>kktTolerance){active.add(j);activeSetAdditions++;}
    if(maximumChange<=tolerance&&Math.max(0,...violations)<=kktTolerance){converged=true;iterations++;break;}
  }
  const kktResidual=Math.max(0,...violations),obj=objective(G,c,sy,beta,n,alpha,rho);
  if(!finite(beta)||!Number.isFinite(obj)||!Number.isFinite(kktResidual))throw new Error('active-set solver produced non-finite result');
  if(!converged){const e=new Error(`active-set elastic-net did not converge: iterations=${iterations}, rho=${rho}, alpha=${alpha}, maxChange=${maximumChange}, kktResidual=${kktResidual}`);e.diagnostics={iterations,rho,alpha,maxChange:maximumChange,kktResidual,objective:obj,activeCount:active.size,coordinateUpdates,fullKktScans,activeSetAdditions,order};throw e;}
  const coefficients=beta.map((v,j)=>v/std.scales[j]),intercept=yMean-dot(std.means,coefficients);
  const selected=[...Array(BASE_COUNT).keys(),...beta.map((v,j)=>Math.abs(v)>coefficientTolerance&&j+1>=BASE_COUNT?j+1:-1).filter(j=>j>=BASE_COUNT)];
  const opts={alpha,rho,tolerance,kktTolerance,maxIterations,coefficientTolerance,zeroCoefficientEpsilon,order};
  const model={
    method:'elastic-net-v013-active-set',...opts,n,intercept,coefficients,standardizedCoefficients:beta,selected,
    selectedNonlinear:selected.filter(j=>j>=BASE_COUNT),iterations,converged,maximumCoefficientChange:maximumChange,kktResidual,objective:obj,
    activeSetSize:active.size,coordinateUpdates,fullKktScans,activeSetAdditions,order,warmStarted:initialCoefficients!=null,warmStartFromAlphaIndex,
    standardization:std,stats,
    predict(x,action){return this.intercept+dot(candidateFeatures(x,action).slice(1),this.coefficients);},
    observe(x,action,y){const prediction=this.predict(x,action);add(this.stats,standardFeatures(x,action,this.standardization),y);const next=fitFromStats(this.stats,this.standardization,opts,this.standardizedCoefficients);Object.assign(this,next);return {prediction,error:y-prediction};},
    toJSON(){return {version:1,method:this.method,options:opts,standardization:this.standardization,stats:cloneStats(this.stats)};}
  };
  return model;
}
export function fitElasticNetActiveSet(rows,options={}) {
  assertRows(rows);
  const std=standardize(rows),stats=emptyStats();
  for(const row of rows)add(stats,standardFeatures(row.x,row.action,std),row.y);
  return fitFromStats(stats,std,options,options.initialCoefficients??null,options.warmStartFromAlphaIndex??null);
}
export function buildClmV013ElasticProblem(rows,rho) {
  assertRows(rows);const std=standardize(rows),stats=emptyStats();
  for(const row of rows)add(stats,standardFeatures(row.x,row.action,std),row.y);
  const s=centered(stats);return {n:s.n,G:s.G,c:s.c,sy:s.sy,standardization:std,rho};
}
export function restoreElasticNetActiveSet(value) {
  if(value?.version!==1||value.method!=='elastic-net-v013-active-set'||!value.options||!value.stats||!value.standardization)throw new Error('invalid persisted active-set elastic-net model');
  const stats=cloneStats(value.stats),std=value.standardization;
  if(!Number.isInteger(stats.n)||stats.n<1||stats.gram.length!==P||stats.cross.length!==P||std.means.length!==P||std.scales.length!==P)throw new Error('invalid active-set sufficient statistics');
  return fitFromStats(stats,std,value.options);
}
