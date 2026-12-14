import test from "node:test";
import assert from "node:assert/strict";
import {ACTIONS,contextAt,visitAt,demandAt,runExperiment,runSuite,runBenchmark} from "../src/e00218.mjs";
const cfg={population:12,epochs:180,phaseLength:60,seed:18,mcSamples:8,futureHorizon:8};
test("five actions and recurring contexts are defined",()=>{assert.equal(ACTIONS.length,5);assert.deepEqual([0,60,120].map(x=>contextAt(x,60)),[0,1,2]);assert.equal(visitAt(180,60),1);});
test("context-shift environment changes only the specified recurring context",()=>{assert.deepEqual(demandAt(0,0,"context_shift"),demandAt(0,1,"context_shift"));assert.notDeepEqual(demandAt(1,0,"context_shift"),demandAt(1,1,"context_shift"));});
test("all policies return bounded and reproducible metrics",()=>{for(const x of runSuite(cfg)){assert.ok(x.meanReward>=0&&x.meanReward<=1);assert.ok(x.meanRegret>=0);assert.equal(x.observations,cfg.population*cfg.epochs);assert.ok(x.acquisitionRate>=0&&x.acquisitionRate<=1);assert.deepEqual(x,runExperiment({...cfg,policy:x.policy}));}});
test("selective acquisition evaluates alternatives and records action changes",()=>{const x=runExperiment({...cfg,policy:"selective_acquisition"});assert.ok(x.candidateEvaluations>0);assert.ok(x.acquisitionDecisions>0);assert.ok(x.changedBestActionCount>=0);assert.equal(x.changedToActionCounts.length,5);});
test("opportunity-cost ablation is measurable",()=>{const a=runExperiment({...cfg,policy:"selective_acquisition"}),b=runExperiment({...cfg,policy:"selective_no_opportunity_cost"});assert.ok(a.acquisitionRate>=0&&b.acquisitionRate>=0);assert.ok(Number.isFinite(a.meanReward)&&Number.isFinite(b.meanReward));});
test("UCB and selective acquisition execute in all environments",()=>{for(const environment of ["stationary","context_shift","high_noise"])for(const policy of ["ucb","selective_acquisition"])assert.ok(runExperiment({...cfg,environment,policy}).observations>0);});
test("paired benchmark compares all policies on common seeds",()=>{const b=runBenchmark({...cfg,seeds:[1,2],environments:["stationary"]});assert.equal(b.results[0].policies.length,9);assert.equal(b.results[0].policies[0].runs,2);});
test("invalid policy, environment and acquisition settings are rejected",()=>{assert.throws(()=>runExperiment({...cfg,policy:"oracle"}),/invalid policy/);assert.throws(()=>runExperiment({...cfg,environment:"unknown"}),/invalid environment/);assert.throws(()=>runExperiment({...cfg,mcSamples:2}),/sample count/);assert.throws(()=>runExperiment({...cfg,futureHorizon:0}),/horizon/);});
test("all policies receive the same number of decision opportunities",()=>{for(const x of runSuite(cfg))assert.equal(x.observations,cfg.population*cfg.epochs);});
test("UCB marks non-incumbent choices as information acquisition",()=>{const x=runExperiment({...cfg,policy:"ucb"});assert.ok(x.acquisitionDecisions>=cfg.population*3*5/cfg.population);});
test("risk-aware acquisition is reproducible and validates its risk weight",()=>{const x=runExperiment({...cfg,policy:"selective_risk_aware"});assert.ok(Number.isFinite(x.meanReward));assert.ok(x.meanRegret>=0);assert.ok(x.acquisitionRate>=0&&x.acquisitionRate<=1);assert.deepEqual(x,runExperiment({...cfg,policy:"selective_risk_aware"}));assert.throws(()=>runExperiment({...cfg,policy:"selective_risk_aware",acquisitionRiskWeight:3}),/risk settings/);});
test("acquisition knowledge changes are classified against the simulation oracle",()=>{for(const environment of ["stationary","context_shift","high_noise"]){const x=runExperiment({...cfg,environment,policy:"selective_acquisition"});assert.ok(x.beneficialAcquisitionChanges>=0);assert.ok(x.harmfulAcquisitionChanges>=0);assert.ok(x.unchangedAccuracyAcquisitionChanges>=0);assert.equal(x.acquisitionChangedBestActionCount,x.beneficialAcquisitionChanges+x.harmfulAcquisitionChanges+x.unchangedAccuracyAcquisitionChanges);assert.equal(x.beneficialRetentionEvaluated,x.beneficialChangesRetained+x.beneficialChangesLost);assert.ok(x.beneficialChangesRetained<=x.beneficialRetentionEvaluated);assert.deepEqual(x,runExperiment({...cfg,environment,policy:"selective_acquisition"}));}});

test("adaptive acquisition learns from online prediction errors and reports bounded controls",()=>{
 for(const environment of ["stationary","context_shift","high_noise"]){
  const x=runExperiment({...cfg,environment,policy:"adaptive_acquisition"});
  assert.ok(Number.isFinite(x.meanReward)&&x.meanRegret>=0);
  assert.ok(x.meanAdaptiveRiskWeight>=0.35*0.5);
  assert.ok(x.meanAdaptiveRiskWeight<=0.35*2);
  assert.ok(x.meanAdaptiveHorizon>=cfg.futureHorizon);
  assert.ok(x.meanAdaptiveHorizon<=Math.ceil(cfg.futureHorizon*1.5));
  assert.ok(x.meanAdaptiveNoiseIndex>=0&&x.meanAdaptiveNoiseIndex<=1);
  assert.ok(x.meanAdaptiveDriftIndex>=0&&x.meanAdaptiveDriftIndex<=1);
  assert.deepEqual(x,runExperiment({...cfg,environment,policy:"adaptive_acquisition"}));
 }
});
test("adaptive acquisition is a distinct seventh policy in paired benchmarks",()=>{
 const b=runBenchmark({...cfg,seeds:[11,12,13],environments:["stationary","high_noise"]});
 for(const row of b.results){
  assert.equal(row.policies.length,9);
  const x=row.policies.find(p=>p.policy==="adaptive_acquisition");
  assert.equal(x.runs,3);assert.equal(x.seedResults.length,3);
  assert.ok(Number.isFinite(x.meanAdaptiveRiskWeight));assert.ok(Number.isFinite(x.meanAdaptiveRiskWeightAtAcquisition));
 }
});

test("adaptive ablations isolate horizon-only and risk-only controls",()=>{
 for(const policy of ["adaptive_horizon_only","adaptive_risk_only","adaptive_acquisition"]){
  const x=runExperiment({...cfg,policy,environment:"high_noise"});
  assert.ok(Number.isFinite(x.meanReward));
  assert.equal(x.adaptiveDecisionCount,cfg.population*cfg.epochs);
  assert.ok(x.adaptiveAcquisitionCount>0);
  assert.ok(Number.isFinite(x.meanAdaptiveRiskWeightAtAcquisition));
  assert.ok(Number.isFinite(x.meanAdaptiveHorizonAtAcquisition));
  if(policy==="adaptive_horizon_only")assert.equal(x.meanAdaptiveRiskWeightAtAcquisition,0.35);
  if(policy==="adaptive_risk_only")assert.equal(x.meanAdaptiveHorizonAtAcquisition,cfg.futureHorizon);
 }
});
test("adaptive diagnostics distinguish decision averages from acquisition averages",()=>{
 const x=runExperiment({...cfg,policy:"adaptive_acquisition",environment:"high_noise"});
 assert.ok(x.adaptiveDecisionCount>x.adaptiveAcquisitionCount);
 assert.ok(x.meanAdaptiveNoiseIndexAtAcquisition>=0&&x.meanAdaptiveNoiseIndexAtAcquisition<=1);
 assert.ok(x.meanAdaptiveDriftIndexAtAcquisition>=0&&x.meanAdaptiveDriftIndexAtAcquisition<=1);
});
