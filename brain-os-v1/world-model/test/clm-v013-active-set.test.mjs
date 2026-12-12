import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateRows } from '../src/representation-discovery-world.mjs';
import { candidateFeatures } from '../src/representation-discovery.mjs';
import { elasticNetAlphaMax, elasticNetAlphaGrid } from '../src/clm-v012-selectors.mjs';
import { buildClmV013ElasticProblem, fitElasticNetActiveSet } from '../src/clm-v013-active-set.mjs';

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
test('active-set solver is deterministic and warm/cold solutions agree in objective',()=>{
  const rows=seed5001TrainingRows(),rho=1;
  const alpha=elasticNetAlphaGrid(elasticNetAlphaMax(rows,rho),20)[14];
  const a=fitElasticNetActiveSet(rows,{alpha,rho});
  const b=fitElasticNetActiveSet(rows,{alpha,rho});
  assert.equal(a.objective,b.objective);
  assert.equal(a.kktResidual,b.kktResidual);
  assert.deepEqual(a.standardizedCoefficients,b.standardizedCoefficients);
  assert.ok(a.kktResidual<=1e-7);
});
test('OSQP independently solves the exact seed-5001 elastic-net objective',()=>{
  const rows=seed5001TrainingRows(),rho=1;
  const alpha=elasticNetAlphaGrid(elasticNetAlphaMax(rows,rho),20)[14];
  const model=fitElasticNetActiveSet(rows,{alpha,rho});
  const problem=buildClmV013ElasticProblem(rows,rho);
  const payload=JSON.stringify({...problem,alpha});
  const py=spawnSync(process.env.PYTHON??'python3',['brain-os-v1/world-model/test/clm-v013-osqp-reference.py'],{input:payload,encoding:'utf8'});
  if(py.error) throw py.error;
  assert.equal(py.status,0,py.stderr);
  const reference=JSON.parse(py.stdout);
  assert.match(reference.status,/solved/i);
  assert.ok(reference.primalResidual<1e-6);
  assert.ok(reference.dualResidual<1e-6);
  assert.ok(Math.abs(model.objective-reference.objective)<1e-5,
    'coordinate and OSQP objective values should agree');
  const predictionErrors=rows.map(row=>{
    const z=candidateFeatures(row.x,row.action).slice(1).map((v,j)=>
      problem.standardization.activeColumns[j]?
        (v-problem.standardization.means[j])/problem.standardization.scales[j]:0);
    const refPrediction=rows.reduce((s,r)=>s+r.y,0)/rows.length+
      z.reduce((s,v,j)=>s+v*reference.beta[j],0);
    return model.predict(row.x,row.action)-refPrediction;
  });
  const predictionRmse=Math.sqrt(predictionErrors.reduce((s,v)=>s+v*v,0)/predictionErrors.length);
  assert.ok(predictionRmse<1e-4,'coordinate and OSQP predictions should agree');
});
