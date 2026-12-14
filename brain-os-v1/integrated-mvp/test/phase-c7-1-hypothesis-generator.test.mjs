import test from "node:test";
import assert from "node:assert/strict";
import {CompositionalHypothesisGenerator} from "../src/hypothesis-generator.mjs";
function makeRows(n=180,seed=41){
 let s=seed>>>0;const rand=()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296*2-1;};
 return Array.from({length:n},()=>{const x=rand(),z=rand(),a=rand();return {state:[x,z],action:[a],nextState:[.25+.4*x-.3*z+.65*x*z+.2*a,.1-.2*x+.5*z*z]};});
}
test("C.7.1 generates compositional hypotheses from experience and recovers held-out interactions",()=>{
 const train=makeRows(180),held=makeRows(80,991);
 const model=new CompositionalHypothesisGenerator({maxTerms:6}).propose(train);
 assert.equal(model.targets.length,2);
 assert.ok(model.targets[0].terms.includes("s0*s1"),JSON.stringify(model.targets[0].terms));
 const rmse=Math.sqrt(held.reduce((sum,r)=>sum+model.predict(r.state,r.action).reduce((s,p,i)=>s+(p-r.nextState[i])**2,0),0)/(held.length*2));
 assert.ok(rmse<1e-5,`held-out RMSE ${rmse}`);
 assert.ok(model.assumptions.some(x=>x.includes("not proof of causal")));
});
test("hypothesis search uses only the supplied observable transition schema",()=>{
 const rows=makeRows();const learner=new CompositionalHypothesisGenerator();
 const baseline=learner.propose(rows);
 const decorated=rows.map((r,i)=>({...r,evaluatorSecret:{correctMechanism:i%2?"wrong":"hidden-answer"},oracleLabel:"must-not-be-read"}));
 const changed=learner.propose(decorated);
 assert.deepEqual(changed.targets,baseline.targets);
});
test("rejects malformed or underspecified experience",()=>{
 assert.throws(()=>new CompositionalHypothesisGenerator().propose([]),/12 transition rows/);
 assert.throws(()=>new CompositionalHypothesisGenerator().propose(makeRows().map(r=>({...r,action:[NaN]}))),/malformed/);
});
