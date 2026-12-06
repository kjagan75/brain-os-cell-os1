import test from "node:test";
import assert from "node:assert/strict";
import {HypothesisRevisionAgent,runRevisionEpisode} from "../src/hypothesis-revision.mjs";

test("agent records initial predictions before observing",()=>{
 const a=new HypothesisRevisionAgent(),e=a.selectExperiment();
 assert.deepEqual(e.predictions.map(p=>p.hypothesis),["positive_slope","negative_slope"]);
 assert.equal(e.x,2);
});
test("detects when both initial explanations poorly fit evidence",()=>{
 const a=new HypothesisRevisionAgent(),e=a.selectExperiment(),r=a.observe(e,4.02);
 assert.equal(r.revisionTriggered,true);
 assert.ok(r.revisedHypothesisSet.includes("quadratic"));
});
test("does not expand model set when an initial explanation fits",()=>{
 const a=new HypothesisRevisionAgent(),e=a.selectExperiment(),r=a.observe(e,2.02);
 assert.equal(r.revisionTriggered,false);
 assert.deepEqual(r.revisedHypothesisSet,["positive_slope","negative_slope"]);
});
test("revised model set includes bounded alternatives and chooses quadratic",()=>{
 const r=runRevisionEpisode({seed:33003,noiseStd:0.1});
 assert.equal(r.hiddenHypothesis,"quadratic");
 assert.equal(r.preferredHypothesis,"quadratic");
});
test("identifies each of four balanced hidden model types",()=>{
 for(let i=0;i<4;i++){
  const r=runRevisionEpisode({seed:33001+i,noiseStd:0.05});
  assert.equal(r.preferredHypothesis,r.hiddenHypothesis);
 }
});
test("reproducible and hidden mapping is not stored on agent",()=>{
 assert.deepEqual(runRevisionEpisode({seed:33002}),runRevisionEpisode({seed:33002}));
 assert.equal(Object.hasOwn(new HypothesisRevisionAgent(),"hiddenHypothesis"),false);
});
test("invalid settings rejected",()=>{
 assert.throws(()=>new HypothesisRevisionAgent({revisionThreshold:0}),/revisionThreshold/);
 assert.throws(()=>runRevisionEpisode({seed:1.2}),/seed/);
});
