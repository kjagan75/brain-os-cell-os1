import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, scoreObservationStream, scoreAdaptiveDirichletDiagnosticStream } from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';

test('ABL-02 current update exactly reproduces the frozen adaptive Dirichlet score stream',()=>{
 const seq=['expected','hazard','degraded',null,'expected','hazard','hazard','degraded'];
 for(const context of DESIGN.contexts){
  const expected=scoreObservationStream(seq,'adaptive-dirichlet',context);
  const actual=scoreAdaptiveDirichletDiagnosticStream(seq,context,'current',70);
  assert.equal(actual.length,expected.length);
  actual.forEach((x,i)=>assert.ok(Math.abs(x-expected[i])<=1e-12));
 }
});

test('ABL-02 isolates decay, pseudo-count and oracle freeze interventions',()=>{
 const seq=Array.from({length:100},(_,i)=>i<50?'expected':(i%3===0?'degraded':'hazard'));
 const context='standard-forward';
 const current=scoreAdaptiveDirichletDiagnosticStream(seq,context,'current',50);
 const freeze=scoreAdaptiveDirichletDiagnosticStream(seq,context,'freeze-after-onset',50);
 const noDecay=scoreAdaptiveDirichletDiagnosticStream(seq,context,'no-decay',50);
 const noPseudo=scoreAdaptiveDirichletDiagnosticStream(seq,context,'no-pseudo-increment',50);
 assert.deepEqual(freeze.slice(0,50),current.slice(0,50));
 assert.notDeepEqual(noDecay,current);
 assert.notDeepEqual(noPseudo,current);
 assert.ok(freeze.slice(50).some((x,i)=>Math.abs(x-current[i+50])>1e-12));
});

test('ABL-02 rejects unknown diagnostic variants',()=>{
 assert.throws(()=>scoreAdaptiveDirichletDiagnosticStream(['expected'],'standard-forward','invented'),/unknown ABL-02 variant/);
});
