import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN, scoreObservationStream, runNuisanceAdaptiveExperiment, evaluateAcceptanceGates, restrictedEpisodeDelays, exactOneSidedUpper95 } from '../src/m15-3-6g1e2-5-2-nuisance-adaptive.mjs';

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
 assert.equal(r.calibration.length,20);
 assert.ok(r.calibration.every(x=>x.pooledSeedClusters===128&&x.nuisanceFamiliesPooled===6));
 assert.equal(r.stationaryConfirmation.length,4*5*6);
 assert.equal(r.pooledStationaryConfirmation.length,4*5);
 assert.equal(r.eventConfirmation.length,4*5*6*5);
 assert.equal(r.blindChallenge.length,4*5*4*5);
 assert.equal(r.blindStationaryConfirmation.length,4*5*4);
 assert.equal(r.detectorInputAudit.labelsPassedToDetector,false);
 assert.equal(r.design.reservedFinalTestSeedsAccessed,false);
 assert.ok(r.stationaryConfirmation.every(x=>x.clusterBootstrap.clusters===64&&x.clusterBootstrap.replicates===2000));
 assert.ok(r.eventConfirmation.every(x=>x.recall.clusters===64&&x.delay.lower95>=0&&x.postEventFalseAlarm.clusters===64));
 assert.ok(r.blindStationaryConfirmation.every(x=>x.falseAlarm.clusters===64));
 assert.ok(r.blindChallenge.every(x=>x.recall.clusters===64&&x.restrictedMeanDelay.clusters===64&&x.preOnsetFalseAlarm.clusters===64));
 assert.ok(r.eventConfirmation.every(x=>x.preOnsetFalseAlarm.method==='one-sided-exact-Clopper-Pearson'&&x.preOnsetFalseAlarm.clusters===64));
 assert.ok(r.blindChallenge.every(x=>x.preOnsetFalseAlarm.method==='one-sided-exact-Clopper-Pearson'&&x.preOnsetFalseAlarm.clusters===64));
 assert.equal(r.acceptanceGates.promotionAuthorized,false);
 assert.equal(r.acceptanceGates.results.length,DESIGN.methods.length);
 assert.deepEqual(evaluateAcceptanceGates(r),r.acceptanceGates);
 assert.equal(r.conclusions.noPromotion,true);
});

test('pre-onset exact upper bound is non-zero with zero alarms and gate rejects a failed stratum',()=>{
 assert.ok(exactOneSidedUpper95(0,64)>0&&exactOneSidedUpper95(0,64)<.05);
 assert.ok(exactOneSidedUpper95(1,64)>.05);
 const r=runNuisanceAdaptiveExperiment(),row=r.eventConfirmation[0];
 const altered=structuredClone(r);
 altered.eventConfirmation[0].preOnsetFalseAlarm={...row.preOnsetFalseAlarm,estimate:1/64,events:1,upper95:.08};
 const result=evaluateAcceptanceGates(altered).results.find(x=>x.method===row.method);
 assert.ok(result.failures.some(x=>x.includes('pre-onset false-alarm')));
});
test('recurring restricted delay charges the full horizon for every missed episode',()=>{
 assert.deepEqual(restrictedEpisodeDelays([72],[[70,98],[130,158]],180),[2,180]);
 assert.deepEqual(restrictedEpisodeDelays([],[[70,98]],180),[180]);
 const r=runNuisanceAdaptiveExperiment();
 const x=r.eventConfirmation.find(x=>x.regime==='recurring');
 assert.ok(Number.isFinite(x.delay.upper95));
});
