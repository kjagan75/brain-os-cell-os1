import test from "node:test";
import assert from "node:assert/strict";
import {fitIsotonicCalibrator,applyIsotonicCalibrator,calibrationMetrics,calibrateItems} from "../src/calibration.mjs";

test("isotonic calibrator is monotone and pools violating adjacent blocks",()=>{
  const fit=fitIsotonicCalibrator([
    {confidence:0.2,correct:true},
    {confidence:0.4,correct:false},
    {confidence:0.4,correct:false},
    {confidence:0.8,correct:true}
  ]);
  const values=[0.1,0.2,0.4,0.6,0.8,1].map(x=>applyIsotonicCalibrator(fit,x));
  for(let i=1;i<values.length;i++) assert.ok(values[i]>=values[i-1]);
  assert.ok(Math.abs(applyIsotonicCalibrator(fit,0.4)-1/3)<1e-12);
  assert.equal(applyIsotonicCalibrator(fit,0.4),applyIsotonicCalibrator(fit,0.2));
});

test("identical confidence values are pooled even when their labels differ",()=>{
  const fit=fitIsotonicCalibrator([
    {confidence:0.5,correct:false},
    {confidence:0.5,correct:true},
    {confidence:0.5,correct:false},
    {confidence:0.5,correct:true}
  ]);
  assert.equal(fit.blocks.length,1);
  assert.equal(applyIsotonicCalibrator(fit,0.5),0.5);
});

test("calibration metrics report ECE, Brier, log loss and reliability bins",()=>{
  const metrics=calibrationMetrics([
    {confidence:1,correct:true},
    {confidence:0,correct:false}
  ]);
  assert.equal(metrics.ece,0);
  assert.equal(metrics.brierScore,0);
  assert.ok(Number.isFinite(metrics.logLoss));
  assert.ok(metrics.logLoss>0);
  assert.equal(metrics.count,2);
  assert.equal(metrics.reliability.reduce((s,x)=>s+x.count,0),2);
});

test("calibrator is applied without changing labels or source items",()=>{
  const items=[{confidence:0.9,correct:false},{confidence:0.8,correct:true}];
  const fit=fitIsotonicCalibrator(items);
  const calibrated=calibrateItems(fit,items);
  assert.equal(items[0].confidence,0.9);
  assert.equal(calibrated[0].rawConfidence,0.9);
  assert.equal(calibrated[0].correct,false);
});

test("invalid calibration inputs are rejected",()=>{
  assert.throws(()=>fitIsotonicCalibrator([]),RangeError);
  assert.throws(()=>applyIsotonicCalibrator({blocks:[]},0.5),TypeError);
  assert.throws(()=>calibrationMetrics([{confidence:1.2,correct:true}]),TypeError);
});
