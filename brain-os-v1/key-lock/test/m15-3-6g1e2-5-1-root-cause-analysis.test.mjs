import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, sampleTrajectory, runRootCauseExperiment } from '../src/m15-3-6g1e2-5-1-root-cause-analysis.mjs';

test('root-cause experiment keeps calibration, confirmation and reserved seeds separate',()=>{
 const a=new Set(DESIGN.calibrationSeeds);
 assert.ok(DESIGN.confirmationSeeds.every(x=>!a.has(x)));
 assert.ok([...a,...DESIGN.confirmationSeeds].every(x=>x<19501||x>19600));
});
test('all candidate methods are non-oracle and every stratum is reported',()=>{
 const r=runRootCauseExperiment();
 assert.equal(r.calibration.length,4*4*7);
 assert.equal(r.stationaryConfirmation.length,4*4*7);
 assert.equal(r.eventConfirmation.length,4*4*7*5);
 assert.equal(r.methodSummary.length,4);
 assert.ok(r.methodSummary.every(x=>x.eventStrata===140&&x.stationaryStrata===28));
 assert.equal(r.design.oracleAlternativeUsed,false);
 assert.equal(r.conclusions.noPromotion,true);
});
test('event delays are non-negative and evidence is finite',()=>{
 const r=runRootCauseExperiment();
 assert.ok(r.eventConfirmation.every(x=>x.meanDelay===null||x.meanDelay>=0));
 assert.ok(r.stationaryConfirmation.every(x=>Number.isFinite(x.threshold)&&x.threshold>=0));
 assert.ok(r.rootCauseAttribution.every(x=>Number.isFinite(x.baselineTotalVariation)&&Number.isFinite(x.meanLagOneRho)));
});

test('class-imbalance and compound generators retain valid non-degenerate categorical observations',()=>{
 for(const condition of ['class-imbalance','compound']){
  const seq=sampleTrajectory(92001,'standard-forward','stationary',condition);
  const seen=new Set(seq.filter(x=>x!==null));
  assert.ok(seen.size>=2,condition+' collapsed to a single category');
  assert.ok(seq.some(x=>x!==null));
 }
});
