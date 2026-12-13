import test from "node:test";
import assert from "node:assert/strict";
import {CALIBRATION_SEEDS,FINAL_EVALUATION_SEEDS,assertCalibrationSeedProtocol,runCalibrationEvaluation} from "../src/calibration-evaluation.mjs";
import {estimateMissingOutcomeSensitivity} from "../src/mnar-sensitivity.mjs";
import {CANDIDATE_DOSES,selectInformationGainIntervention} from "../src/information-gain.mjs";
import {makeRng} from "../src/rng.mjs";
import {CONDITIONS} from "../src/world.mjs";

test("E2E-10.3 calibration and final seed ranges are disjoint and frozen",()=>{
  assert.equal(assertCalibrationSeedProtocol(),true);
  assert.equal(CALIBRATION_SEEDS.length,200);
  assert.equal(FINAL_EVALUATION_SEEDS.length,200);
  assert.throws(()=>assertCalibrationSeedProtocol([2001,2002],[2002,3001]),/leakage/);
});

test("held-out calibration evaluation fits only on calibration seeds and reports paired proper scores",()=>{
  const result=runCalibrationEvaluation();
  assert.equal(result.protocol.calibrationCases,600);
  assert.equal(result.protocol.finalCases,600);
  assert.equal(result.protocol.finalEvaluationSeeds[0],3001);
  assert.equal(result.protocol.finalEvaluationSeeds[1],3200);
  assert.ok(Number.isFinite(result.raw.brierScore));
  assert.ok(Number.isFinite(result.calibrated.brierScore));
  assert.ok(Number.isFinite(result.paired.brierDeltaBootstrap95.lower));
  assert.equal(result.finalCases.length,600);
  // A one-class calibration set is not sufficient evidence of calibrated probabilities,
  // even when its held-out Brier score appears to improve.
  assert.equal(result.calibrationLabelBalance.hasBothClasses,false);
  assert.equal(result.paired.improvementSupported,false);
  assert.match(result.interpretation,/not identifiable/);
});

test("MNAR sensitivity reports arm-specific missingness and abstains when conclusions vary",()=>{
  const rows=[];
  for(let i=0;i<10;i++) {
    rows.push({requestedX:-1,y:i<5?0:null});
    rows.push({requestedX:1,y:i<5?1:null});
  }
  const result=estimateMissingOutcomeSensitivity(rows);
  assert.equal(result.arms[0].observationRate,0.5);
  assert.equal(result.arms[1].observationRate,0.5);
  assert.equal(result.status,"sensitivity-dependent");
  assert.equal(result.robust,false);
  assert.ok(result.effectRange.min<0.35&&result.effectRange.max>0.35);
});

test("MNAR sensitivity is stable when no outcomes are missing",()=>{
  const rows=[];
  for(let i=0;i<40;i++) rows.push({requestedX:i%2?-1:1,y:i%2?-1:1});
  const result=estimateMissingOutcomeSensitivity(rows,{minDelta:-0.5,maxDelta:0.5,step:0.5,effectThreshold:0.35});
  assert.equal(result.arms[0].missingRate,0);
  assert.equal(result.arms[1].missingRate,0);
  assert.equal(result.status,"causal-effect-supported");
});

test("information-gain selector scores the full bounded candidate set",()=>{
  const result=selectInformationGainIntervention([1/3,1/3,1/3],CONDITIONS[0],makeRng(7));
  assert.ok(CANDIDATE_DOSES.includes(result.action));
  assert.deepEqual(result.scores.map(x=>x.x),[-1,0,1]);
  assert.ok(result.scores.every(x=>Number.isFinite(x.expectedInformationGain)));
});
