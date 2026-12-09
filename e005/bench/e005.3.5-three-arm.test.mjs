import test from "node:test";
import assert from "node:assert/strict";
import { ConfirmedResidualShiftDetector } from "../../brain-os/learning/sequential-drift-detector.mjs";
import { PriorConfirmedResidualShiftDetector } from "./prior-confirmed-detector.mjs";

const low=Array(16).fill(0.1);
const high=Array(8).fill(0.36);

test("current sequential detector ignores a five-observation transient",()=>{
  const detector=new ConfirmedResidualShiftDetector({baselineWindowSize:16,comparisonWindowSize:8,minimumEffect:0.2,confidenceMultiplier:1.8});
  const signals=[];
  for(const [index,value] of [...low,...Array(5).fill(0.8)].entries()){
    const result=detector.update(value);
    if(result.signal) signals.push(index);
  }
  assert.deepEqual(signals,[]);
});

test("current sequential detector confirms a sustained shift after two qualifying micro-windows",()=>{
  const detector=new ConfirmedResidualShiftDetector({baselineWindowSize:16,comparisonWindowSize:8,minimumEffect:0.2,confidenceMultiplier:1.8});
  const results=[...low,...high].map(value=>detector.update(value));
  assert.equal(results.filter(result=>result.signal).length,1);
  assert.equal(results.at(-1).direction,"residual-increase");
});

test("pinned prior detector reproduces the one-block confirmation behavior",()=>{
  const detector=new PriorConfirmedResidualShiftDetector({baselineWindowSize:12,comparisonWindowSize:8,minimumEffect:0.2,confidenceMultiplier:2.35});
  const results=[...Array(12).fill(0.1),...Array(8).fill(0.36)].map(value=>detector.update(value));
  assert.equal(results.at(-1).signal,true);
  assert.equal(results.at(-1).direction,"residual-increase");
});

test("context-keyed detector instances isolate two distinct residual regimes",()=>{
  const detectors=new Map(), signals=[];
  const observations=[
    ...Array(20).fill({context:"region-a",residual:0.1}),
    ...Array(20).fill({context:"region-b",residual:0.75}),
    ...Array(20).fill({context:"region-a",residual:0.1})
  ];
  for(const observation of observations){
    if(!detectors.has(observation.context)) detectors.set(observation.context,
      new ConfirmedResidualShiftDetector({baselineWindowSize:16,comparisonWindowSize:8,minimumEffect:0.2,confidenceMultiplier:1.8}));
    const result=detectors.get(observation.context).update(observation.residual);
    if(result.signal) signals.push(observation.context);
  }
  assert.deepEqual(signals,[]);
  assert.equal(detectors.size,2);
});
