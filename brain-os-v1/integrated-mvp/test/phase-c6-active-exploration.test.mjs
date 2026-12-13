import test from 'node:test';
import assert from 'node:assert/strict';
import {OpenSetNoveltyDetector,expectedInformationGain,selectInformativeExperiment,updateHypotheses} from '../src/active-exploration.mjs';

const hypotheses=[
 {id:'h0',weight:1,predictions:{a:'x',b:'x',c:'x',noise:{x:0.5,y:0.5}}},
 {id:'h1',weight:1,predictions:{a:'x',b:'y',c:'y',noise:{x:0.5,y:0.5}}},
 {id:'h2',weight:1,predictions:{a:'y',b:'x',c:'y',noise:{x:0.5,y:0.5}}},
 {id:'h3',weight:1,predictions:{a:'y',b:'y',c:'x',noise:{x:0.5,y:0.5}}}
];
const experiments=['a','b','c','noise'].map(id=>({id,cost:1}));
test('novelty detector calibrates only from known examples and abstains on malformed input',()=>{
 const detector=new OpenSetNoveltyDetector({quantile:0.95,padding:1.5});
 const known=[[0,0],[0.1,0],[0,0.1],[4,4],[4.1,4],[4,4.1]];
 detector.fit(known);
 assert.equal(detector.classify([0.05,0.02]).status,'known');
 assert.equal(detector.classify([0.18,0.18]).status,'uncertain');
 assert.equal(detector.classify([12,0]).status,'novel');
 assert.equal(detector.classify([1]).status,'abstain');
 const frozen=detector.freeze();assert.equal(OpenSetNoveltyDetector.restore(frozen).hash(),detector.hash());
});
test('expected information gain distinguishes diagnostic probes from uninformative noise',()=>{
 assert.ok(expectedInformationGain(hypotheses,experiments[0])>0.99);
 assert.ok(expectedInformationGain(hypotheses,experiments[3])<1e-9);
 const selected=selectInformativeExperiment(hypotheses,experiments);
 assert.notEqual(selected.experiment.id,'noise');
 const uncertainty=selectInformativeExperiment(hypotheses,experiments,{strategy:'uncertainty'});
 assert.equal(uncertainty.experiment.id,'noise');
});
test('Bayesian evidence updates posterior and rejects impossible outcomes without corrupting it',()=>{
 const result=updateHypotheses(hypotheses,experiments[0],'x');
 assert.equal(result.status,'updated');
 assert.deepEqual(result.hypotheses.filter(h=>h.weight>0).map(h=>h.id),['h0','h1']);
 const impossible=updateHypotheses(result.hypotheses,experiments[0],'z');
 assert.equal(impossible.status,'inconsistent-evidence');
 assert.equal(impossible.hypotheses.reduce((sum,h)=>sum+h.weight,0),1);
});
