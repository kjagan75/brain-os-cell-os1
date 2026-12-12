import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateRows } from '../src/representation-discovery-world.mjs';
import { candidateFeatures } from '../src/representation-discovery.mjs';
import { elasticNetAlphaMax, elasticNetAlphaGrid } from '../src/clm-v012-selectors.mjs';
import { buildClmV013ElasticProblem, fitElasticNetActiveSet } from '../src/clm-v013-active-set.mjs';
import { ClmV012SqliteStore } from '../src/clm-v012-sqlite-store.mjs';

function seed5001TrainingRows() {
  const seed=5001, mapSeed=seed*31+1;
  return [
    ...generateRows({seed:seed*31+2,mapSeed,count:700,actionMode:'isolated'}),
    ...generateRows({seed:seed*31+3,mapSeed,count:40,actionMode:'joint'})
  ];
}
test('active-set repairs inactive KKT violators and reaches full-coordinate optimum',()=>{
  const rows=Array.from({length:80},(_,i)=>{
    const a=Math.sin(i*.17), b=Math.cos(i*.13);
    return {x:[a,b,0,0,0,0,0,0],action:[0,0],y:.4+1.3*a-.7*b};
  });
  const alpha=elasticNetAlphaMax(rows,1)*.08;
  const model=fitElasticNetActiveSet(rows,{alpha,rho:1,initialCoefficients:Array(63).fill(0)});
  assert.equal(model.converged,true);
  assert.ok(model.fullKktScans>0);
  assert.ok(model.kktResidual<=1e-7);
  assert.ok(model.activeSetSize>=2);
  assert.ok(model.activeSetAdditions>=1);
});
test('active-set solver is deterministic and warm/cold solutions agree on a well-conditioned fixture',()=>{
  const rows=Array.from({length:80},(_,i)=>{
    const a=Math.sin(i*.17), b=Math.cos(i*.13);
    return {x:[a,b,0,0,0,0,0,0],action:[0,0],y:.4+1.3*a-.7*b};
  });
  const rho=.75,alphaMax=elasticNetAlphaMax(rows,rho),alpha=alphaMax*.1;
  const high=fitElasticNetActiveSet(rows,{alpha:alphaMax,rho});
  const warm=fitElasticNetActiveSet(rows,{alpha,rho,initialCoefficients:high.standardizedCoefficients,warmStartFromAlphaIndex:0});
  const cold=fitElasticNetActiveSet(rows,{alpha,rho});
  assert.equal(warm.objective,cold.objective);
  assert.deepEqual(warm.standardizedCoefficients,cold.standardizedCoefficients);
  assert.ok(warm.kktResidual<=1e-7);
  assert.ok(cold.kktResidual<=1e-7);
});
test('OSQP independently solves the exact seed-5001 pure-Lasso objective',()=>{
  const rows=seed5001TrainingRows(),rho=1;
  const alpha=elasticNetAlphaGrid(elasticNetAlphaMax(rows,rho),20)[14];
  const problem=buildClmV013ElasticProblem(rows,rho);
  const payload=JSON.stringify({...problem,alpha});
  const py=spawnSync(process.env.PYTHON??'python3',['test/clm-v013-osqp-reference.py'],{input:payload,encoding:'utf8'});
  if(py.error) throw py.error;
  assert.equal(py.status,0,py.stderr);
  const reference=JSON.parse(py.stdout);
  assert.match(reference.status,/solved/i);
  assert.ok(reference.primalResidual<1e-6);
  assert.ok(reference.dualResidual<1e-6);
  assert.ok(Number.isFinite(reference.objective));
  const violations=reference.beta.map((v,j)=>{
    let gradient=-problem.c[j];
    for(let k=0;k<63;k++) gradient+=problem.G[j][k]*reference.beta[k];
    gradient/=problem.n;
    return Math.abs(v)>1e-10?Math.abs(gradient+alpha*Math.sign(v)):Math.max(0,Math.abs(gradient)-alpha);
  });
  assert.ok(Math.max(...violations)<1e-6,'OSQP reference solution must satisfy the Lasso KKT conditions');
});
test('cyclic ordering failure is retained as a diagnostic, not hidden by tolerance changes',()=>{
  const rows=seed5001TrainingRows(),rho=1;
  const alpha=elasticNetAlphaGrid(elasticNetAlphaMax(rows,rho),20)[14];
  assert.throws(()=>fitElasticNetActiveSet(rows,{alpha,rho,order:'cyclic'}),error=>{
    assert.match(error.message,/did not converge/);
    assert.equal(error.diagnostics.order,'cyclic');
    assert.equal(error.diagnostics.iterations,20000);
    assert.ok(error.diagnostics.kktResidual>1e-7);
    return true;
  });
});

test('largest-violation ordering failure is retained as a diagnostic',()=>{
  const rows=seed5001TrainingRows(),rho=1;
  const alpha=elasticNetAlphaGrid(elasticNetAlphaMax(rows,rho),20)[14];
  assert.throws(()=>fitElasticNetActiveSet(rows,{alpha,rho,order:'largest-violation'}),error=>{
    assert.match(error.message,/did not converge/);
    assert.equal(error.diagnostics.order,'largest-violation');
    assert.equal(error.diagnostics.iterations,20000);
    assert.ok(error.diagnostics.kktResidual>1e-7);
    return true;
  });
});
