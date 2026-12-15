import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, scoreObservationStream, runNuisanceAdaptiveExperiment } from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';

test('calibration, confirmation, blind and reserved seed partitions are disjoint',()=>{
 const groups=[DESIGN.calibrationSeeds,DESIGN.confirmationSeeds,DESIGN.blindSeeds];
 const all=groups.flat();
 assert.equal(new Set(all).size,all.length);
 assert.ok(all.every(s=>s<19501||s>19600));
});

test('detectors consume observations and context only, with causal prefix invariance',()=>{
 for(const method of DESIGN.methods){
  const prefix=['expected','expected','degraded',null,'expected','hazard'];
  const a=scoreObservationStream(prefix,method,'standard-forward');
  const b=scoreObservationStream([...prefix,'hazard','hazard','degraded'],method,'standard-forward').slice(0,prefix.length);
  assert.deepEqual(a,b,method);
  assert.ok(a.every(Number.isFinite));
  assert.equal(a[3],0,'missing observation must not create evidence');
 }
});

test('adaptive experiment reports cluster intervals and keeps blind challenge separate',()=>{
 const r=runNuisanceAdaptiveExperiment();
 assert.equal(r.calibration.length,16);
 assert.ok(r.calibration.every(x=>x.pooledSeedClusters===64&&x.nuisanceFamiliesPooled===6));
 assert.equal(r.stationaryConfirmation.length,4*4*6);
 assert.equal(r.pooledStationaryConfirmation.length,4*4);
 assert.equal(r.eventConfirmation.length,4*4*6*5);
 assert.equal(r.blindChallenge.length,4*4*4*5);
 assert.equal(r.detectorInputAudit.labelsPassedToDetector,false);
 assert.equal(r.design.reservedFinalTestSeedsAccessed,false);
 assert.ok(r.stationaryConfirmation.every(x=>x.clusterBootstrap.clusters===32&&x.clusterBootstrap.replicates===2000));
 assert.ok(r.eventConfirmation.every(x=>x.recall.clusters===32&&x.delay.lower95>=0&&x.postEventFalseAlarm.clusters===32));
 assert.equal(r.conclusions.noPromotion,true);
});
