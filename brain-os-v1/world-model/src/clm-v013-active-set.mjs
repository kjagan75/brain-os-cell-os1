import { candidateFeatures } from './representation-discovery.mjs';
import { standardizeTrainingRows } from './clm-v012-selectors.mjs';

const P = 63;
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const finite = a => a.every(Number.isFinite);
const soft = (v,t) => Math.sign(v)*Math.max(0,Math.abs(v)-t);

function statsFor(rows, standardization) {
  const gram=Array.from({length:P},()=>Array(P).fill(0));
  const cross=Array(P).fill(0), sumX=Array(P).fill(0);
  let ySum=0,y2=0,n=0;
  for(const row of rows) {
    const raw=candidateFeatures(row.x,row.action).slice(1);
    const x=raw.map((v,j)=>standardization.activeColumns[j]?(v-standardization.means[j])/standardization.scales[j]:0);
    n++; ySum+=row.y; y2+=row.y*row.y;
    for(let i=0;i<P;i++) {
      sumX[i]+=x[i]; cross[i]+=x[i]*row.y;
      for(let j=0;j<=i;j++) { gram[i][j]+=x[i]*x[j]; if(i!==j) gram[j][i]=gram[i][j]; }
    }
  }
  const yMean=ySum/n, G=Array.from({length:P},()=>Array(P).fill(0)), c=Array(P).fill(0);
  for(let i=0;i<P;i++) {
    c[i]=cross[i]-sumX[i]*yMean;
    for(let j=0;j<P;j++) G[i][j]=gram[i][j]-sumX[i]*sumX[j]/n;
  }
  return {n,G,c,sy:y2-ySum*ySum/n,yMean};
}
function kkt(G,c,beta,n,alpha,rho,activeColumns,eps) {
  const l1=alpha*rho,l2=alpha*(1-rho), violations=Array(P).fill(0);
  for(let j=0;j<P;j++) {
    if(!activeColumns[j]) continue;
    let g=-c[j];
    for(let k=0;k<P;k++) g+=G[j][k]*beta[k];
    g=g/n+l2*beta[j];
    violations[j]=Math.abs(beta[j])>eps?Math.abs(g+l1*Math.sign(beta[j])):Math.max(0,Math.abs(g)-l1);
  }
  return violations;
}
function objective(G,c,sy,beta,n,alpha,rho) {
  let quadratic=0;
  for(let i=0;i<P;i++) quadratic+=beta[i]*dot(G[i],beta);
  return Math.max(0,sy-2*dot(beta,c)+quadratic)/(2*n)
    +alpha*rho*beta.reduce((s,v)=>s+Math.abs(v),0)
    +0.5*alpha*(1-rho)*dot(beta,beta);
}

export function buildClmV013ElasticProblem(rows,rho) {
  if(!Array.isArray(rows)||!rows.length||!(rho>0&&rho<=1)) throw new Error('invalid reference problem inputs');
  const standardization=standardizeTrainingRows(rows), s=statsFor(rows,standardization);
  return {n:s.n,G:s.G,c:s.c,sy:s.sy,standardization,rho};
}

export function fitElasticNetActiveSet(rows,{
  alpha,rho=0.75,tolerance=1e-7,kktTolerance=1e-7,maxIterations=20000,
  coefficientTolerance=1e-7,zeroCoefficientEpsilon=1e-10,
  initialCoefficients=null,warmStartFromAlphaIndex=null,order='cyclic'
}={}) {
  if(!(alpha>0)||!(rho>0&&rho<=1)||!(tolerance>0)||!(kktTolerance>0)||
    !Number.isInteger(maxIterations)||maxIterations<1||!['cyclic','largest-violation'].includes(order))
    throw new Error('invalid active-set elastic-net configuration');
  const standardization=standardizeTrainingRows(rows), s=statsFor(rows,standardization);
  const {G,c,sy,n,yMean}=s, beta=initialCoefficients==null?Array(P).fill(0):initialCoefficients.slice();
  if(beta.length!==P||!finite(beta)) throw new Error('active-set warm start must contain 63 finite coefficients');
  const active=new Set(beta.map((v,j)=>Math.abs(v)>zeroCoefficientEpsilon&&standardization.activeColumns[j]?j:-1).filter(j=>j>=0));
  const l1=alpha*rho,l2=alpha*(1-rho);
  let iterations=0,maximumChange=Infinity,violations=Array(P).fill(Infinity),converged=false;
  let coordinateUpdates=0,fullKktScans=0,activeSetAdditions=0;
  for(;iterations<maxIterations;iterations++) {
    const ordered=[...active].sort((a,b)=>a-b);
    if(order==='largest-violation'&&ordered.length) {
      const current=kkt(G,c,beta,n,alpha,rho,standardization.activeColumns,zeroCoefficientEpsilon);
      ordered.sort((a,b)=>current[b]-current[a]||a-b);
    }
    maximumChange=0;
    for(const j of ordered) {
      const old=beta[j];
      let partial=c[j];
      for(let k=0;k<P;k++) if(k!==j) partial-=G[j][k]*beta[k];
      const next=soft(partial/n,l1)/(G[j][j]/n+l2);
      beta[j]=next; maximumChange=Math.max(maximumChange,Math.abs(next-old)); coordinateUpdates++;
    }
    violations=kkt(G,c,beta,n,alpha,rho,standardization.activeColumns,zeroCoefficientEpsilon);
    fullKktScans++;
    let added=0;
    for(let j=0;j<P;j++) if(!active.has(j)&&violations[j]>kktTolerance) {active.add(j);added++;}
    activeSetAdditions+=added;
    const maxKkt=Math.max(0,...violations);
    if(maximumChange<=tolerance&&maxKkt<=kktTolerance) {converged=true;iterations++;break;}
  }
  const maxKkt=Math.max(0,...violations), obj=objective(G,c,sy,beta,n,alpha,rho);
  if(!finite(beta)||!Number.isFinite(obj)||!Number.isFinite(maxKkt)) throw new Error('active-set solver produced non-finite result');
  if(!converged) {
    const error=new Error(`active-set elastic-net did not converge: iterations=${iterations}, rho=${rho}, alpha=${alpha}, maxChange=${maximumChange}, kktResidual=${maxKkt}`);
    error.diagnostics={iterations,rho,alpha,maxChange:maximumChange,kktResidual:maxKkt,objective:obj,activeCount:active.size,coordinateUpdates,fullKktScans,activeSetAdditions,order};
    throw error;
  }
  const coefficients=beta.map((v,j)=>v/standardization.scales[j]);
  const intercept=yMean-dot(standardization.means,coefficients);
  const selected=[...Array(11).keys(),...beta.map((v,j)=>Math.abs(v)>coefficientTolerance&&j+1>=11?j+1:-1).filter(j=>j>=11)];
  return {
    method:'elastic-net-v013-active-set',alpha,rho,tolerance,kktTolerance,maxIterations,
    n,intercept,coefficients,standardizedCoefficients:beta,selected,
    selectedNonlinear:selected.filter(j=>j>=11),iterations,converged,
    maximumCoefficientChange:maximumChange,kktResidual:maxKkt,objective:obj,
    activeSetSize:active.size,coordinateUpdates,fullKktScans,activeSetAdditions,order,
    warmStarted:initialCoefficients!=null,warmStartFromAlphaIndex,standardization,
    predict(x,action){return this.intercept+dot(candidateFeatures(x,action).slice(1),this.coefficients);}
  };
}
