import test from 'node:test';
import assert from 'node:assert/strict';
import {CausalExperimentDesigner} from '../src/causal-experiment-designer.mjs';

const hypotheses=[
 {id:'cause-a',weight:1,predictions:{control:'off',treatA:'on',treatB:'off'}},
 {id:'cause-b',weight:1,predictions:{control:'off',treatA:'off',treatB:'on'}}
];
const pairA={id:'matched-a',cost:2,control:{id:'control',contextKey:'same-state'},treatment:{id:'treatA',contextKey:'same-state'}};
const pairB={id:'matched-b',cost:2,control:{id:'control',contextKey:'same-state'},treatment:{id:'treatB',contextKey:'same-state'}};
test('designer selects a matched intervention that separates competing causal explanations',()=>{
 const designer=new CausalExperimentDesigner({hypotheses});
 const selected=designer.chooseMatchedExperiment([pairA,pairB]);
 assert.equal(selected.status,'selected');
 assert.ok(['matched-a','matched-b'].includes(selected.pair.id));
 assert.ok(selected.expectedInformationGainPerCost>0);
});
test('unmatched comparisons are rejected rather than mistaken for causal evidence',()=>{
 const designer=new CausalExperimentDesigner({hypotheses});
 const bad={...pairA,treatment:{...pairA.treatment,contextKey:'different-state'}};
 assert.deepEqual(designer.chooseMatchedExperiment([bad]),{status:'abstain',reason:'no-matched-comparison'});
 assert.throws(()=>designer.observeMatchedResult({pair:bad,controlOutcome:'off',treatmentOutcome:'on',episodeId:1,contextKey:'same-state'}),/Matched intervention/);
});
test('negative and positive matched outcomes retain provenance and update posterior',()=>{
 const designer=new CausalExperimentDesigner({hypotheses});
 const selected=designer.chooseMatchedExperiment([pairA]);
 const result=designer.observeMatchedResult({pair:selected.pair,controlOutcome:'off',treatmentOutcome:'on',episodeId:'heldout-1',contextKey:'same-state'});
 assert.equal(result.status,'updated');
 assert.equal(designer.evidence.length,1);
 assert.equal(designer.evidence[0].episodeId,'heldout-1');
 assert.equal(designer.posterior.find(h=>h.id==='cause-a').weight,1);
 const restored=CausalExperimentDesigner.restore(designer.freeze());
 assert.equal(restored.evidence.length,1);
 assert.throws(()=>restored.observeMatchedResult({pair:pairA,controlOutcome:'off',treatmentOutcome:'off',episodeId:2,contextKey:'same-state'}),/frozen/);
});
