import {writeFileSync} from "node:fs";
import {CompositionalHypothesisGenerator} from "../src/hypothesis-generator.mjs";
function rngFor(seed){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296*2-1;};}
function rows(seed,n){const rng=rngFor(seed);return Array.from({length:n},()=>{const x=rng(),z=rng(),a=rng();return{state:[x,z],action:[a],nextState:[.25+.4*x-.3*z+.65*x*z+.2*a,.1-.2*x+.5*z*z]};});}
function rmse(predict,data){let sum=0,count=0;for(const r of data){const p=predict(r.state,r.action);for(let i=0;i<p.length;i++){sum+=(p[i]-r.nextState[i])**2;count++;}}return Math.sqrt(sum/count);}
const results=[];
for(let seed=1;seed<=20;seed++){
 const train=rows(seed,180),test=rows(seed+10000,160);
 const compositional=new CompositionalHypothesisGenerator({maxTerms:6}).propose(train);
 const additive=new CompositionalHypothesisGenerator({maxTerms:6,includeSquares:false,includeInteractions:false}).propose(train);
 results.push({seed,compositionalRmse:rmse((s,a)=>compositional.predict(s,a),test),additiveRmse:rmse((s,a)=>additive.predict(s,a),test),persistenceRmse:rmse((s)=>s,test),selectedTerms:compositional.targets.map(t=>t.terms)});
}
const winsAdditive=results.filter(r=>r.compositionalRmse<r.additiveRmse).length;
const winsPersistence=results.filter(r=>r.compositionalRmse<r.persistenceRmse).length;
const report={schemaVersion:1,experiment:"C.7.1 learner-generated compositional numeric hypothesis search",seeds:results.length,trainPerSeed:180,heldOutPerSeed:160,trainTestSeedOffset:10000,hiddenMechanism:"two-output nonlinear numeric transition with state interaction and square term; hidden from learner",learnerInputs:["state","action","nextState"],comparators:["main-effect-only BIC forward search","persistence"],results,wins:{additive:winsAdditive,persistence:winsPersistence},meanRmse:{compositional:results.reduce((s,r)=>s+r.compositionalRmse,0)/results.length,additive:results.reduce((s,r)=>s+r.additiveRmse,0)/results.length,persistence:results.reduce((s,r)=>s+r.persistenceRmse,0)/results.length},limitations:["synthetic numeric transitions","the candidate grammar is supplied as an inductive bias","BIC forward selection is heuristic","the held-out mechanism is a known benchmark family, not a fully open-world task"]};
writeFileSync(process.argv[2]??"/tmp/c7-1-benchmark.json",JSON.stringify(report,null,2));
console.log(JSON.stringify({seeds:report.seeds,wins:report.wins,meanRmse:report.meanRmse}));
