import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runM1536G1} from '../src/m15-3-6g1-sensitivity-recurrence-calibration.mjs';

test('G.1 uses independent seeds, multi-scale detection and whole-population calibration',()=>{
 const path=join(tmpdir(),'m15-3-6g1b-test.json');
 try{
  const r=runM1536G1({outputPath:path}),saved=JSON.parse(readFileSync(path,'utf8'));
  const all=[...r.design.trainSeeds,...r.design.validationSeeds,...r.design.confirmationSeeds];
  assert.equal(new Set(all).size,all.length);
  assert.equal(r.design.finalTest19501to19600Accessed,false);
  assert.equal(r.design.confirmationUsedForTuning,false);
  assert.equal(r.plannerIntegration,false);
  assert.equal(saved.schema,'m15.3.6g1b-v1');
  assert.equal(r.uncertainty.confidenceIntervals.detectionRate.replicates,2000);
  assert.equal(r.uncertainty.confidenceIntervals.detectionRate.clusterUnit,'confirmation seed');
  assert.equal(r.uncertainty.seedLevelRows,64);
  assert.equal(r.uncertainty.seedLevelMetrics.length,64);
  for(const metric of Object.values(r.uncertainty.confidenceIntervals)) assert.ok(metric.lower95<=metric.upper95);
  assert.ok(r.uncertainty.confidenceIntervals.detectionRate.upper95>r.uncertainty.confidenceIntervals.detectionRate.lower95,'bootstrap interval must reflect seed-cluster variation');
  const seedMean=r.uncertainty.seedLevelMetrics.reduce((sum,row)=>sum+row.detectionRate,0)/64;
  assert.ok(Math.abs(seedMean-r.uncertainty.confidenceIntervals.detectionRate.pointEstimate)<1e-12);
  assert.equal(r.confirmation.preShiftFalseAlarmEpisodes<=r.confirmation.shiftEpisodes,true);
  assert.ok(r.confirmation.preShiftFalseAlarmEvents>=r.confirmation.preShiftFalseAlarmEpisodes);
  assert.equal(r.thresholdRobustness.validationOnly,true);
  assert.deepEqual(r.design.windows,[8,16,24,40]);
  assert.equal(r.calibration.wholePopulation.count,r.calibration.wholePopulationRows);
  assert.ok(r.calibration.missedRows>0);
  assert.ok(r.confirmation.recurrenceSecondSegmentDetectionRate>=0);
  for(const context of r.design.contexts) assert.ok(r.thresholdSelection.byContext[context].threshold>0);
  for(const name of ['segmentDetectionRate','stationaryFalseAlarmRate','preShiftFalseAlarmRate','meanDetectionDelay','recurrenceSecondSegmentDetectionRate','wholePopulationEce','brierNoWorseThanFrozenBaseline']) assert.equal(typeof r.acceptance.gates[name],'boolean');
 }finally{rmSync(path,{force:true});}
});
