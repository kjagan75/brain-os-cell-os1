import test from "node:test";
import assert from "node:assert/strict";
import {HypothesisExperimentAgent,runHypothesisEpisode} from "../src/hypothesis-experiment.mjs";

test("agent generates competing predictions before observing",()=>{
 const a=new HypothesisExperimentAgent(), candidates=a.predictCandidates();
 assert.deepEqual(candidates.map(x=>x.x),[-1,0,1]);
 assert.equal(candidates.find(x=>x.x===0).predictions[0].outcome,0);
 assert.equal(a.selectDiscriminatingExperiment().disagreement,2);
});
test("selected experiment maximises disagreement between hypotheses",()=>{
 const a=new HypothesisExperimentAgent(), chosen=a.selectDiscriminatingExperiment();
 assert.ok(Math.abs(chosen.x)===1);
 assert.equal(chosen.predictions.length,2);
});
test("observation updates both hypothesis scores and logs prediction-first trace",()=>{
 const a=new HypothesisExperimentAgent(), exp=a.selectDiscriminatingExperiment();
 const trace=a.observe(exp,0.9);
 assert.equal(trace.predictionMadeBeforeObservation,true);
 assert.equal(Object.keys(trace.updatedHypothesisScores).length,2);
 assert.ok(trace.preferredHypothesis);
});
test("seed set balances the two hidden explanations",()=>{
 const even=runHypothesisEpisode({seed:24002}), odd=runHypothesisEpisode({seed:24001});
 assert.equal(even.hiddenHypothesis,"positive_slope");
 assert.equal(odd.hiddenHypothesis,"negative_slope");
});
test("episode is deterministic and keeps hidden hypothesis outside agent",()=>{
 const a=runHypothesisEpisode({seed:991}), b=runHypothesisEpisode({seed:991});
 assert.deepEqual(a,b);
 assert.equal(Object.hasOwn(new HypothesisExperimentAgent(),"hiddenHypothesis"),false);
});
test("selected intervention distinguishes hypotheses while x=0 cannot",()=>{
 const a=new HypothesisExperimentAgent();
 const candidates=a.predictCandidates();
 const uninformative=candidates.find(x=>x.x===0);
 assert.equal(Math.abs(uninformative.predictions[0].outcome-uninformative.predictions[1].outcome),0);
 const r=runHypothesisEpisode({seed:42,noiseStd:0.01});
 assert.equal(r.learnedCorrect,true);
});
test("invalid settings rejected",()=>{
 assert.throws(()=>runHypothesisEpisode({seed:1.2}),/seed/);
 assert.throws(()=>runHypothesisEpisode({noiseStd:0}),/noiseStd/);
});
