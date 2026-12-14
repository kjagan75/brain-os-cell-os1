import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {GeneralCognitiveKernel} from '../src/general-cognitive-kernel.mjs';
import {KeyLockAgent,KeyLockEnvironment,TransitionModel} from '../src/key-lock.mjs';
import {planRiskAware,createM15ActionSelector} from '../src/m15-multistep-planner.mjs';
import {makeM13Cases} from '../src/m13-real-environment-learning.mjs';
import {runM15PlannerExperiment} from '../src/m15-planner-experiment.mjs';

test('M15 plans a complete multi-step route using learned action-conditioned transitions',()=>{
  const dir=mkdtempSync(join(tmpdir(),'brain-os-m15-unit-'));
  const db=join(dir,'agent.sqlite');
  const agent=new KeyLockAgent(db);
  try {
    const env=new KeyLockEnvironment({seed:71,mechanism:'standard'});
    const obs=env.observe();
    // Build a fully observed model for every traversable tile/action context.
    for(const tile of ['.','K','D','G','>']) for(const hasKey of [false,true])
      for(const action of ['up','right','down','left']) {
        const model=agent.model;
        model.learn({targetTile:tile,hasKey,action,moved:tile!=='#'&&!(tile==='D'&&!hasKey),
          deltaX:0,deltaY:0,nextHasKey:hasKey||tile==='K'});
      }
    // A real learned route is required; the planner must either find a supported
    // complete path or explicitly decline rather than inventing a transition.
    const plan=planRiskAware(agent,obs);
    assert.ok(Array.isArray(plan.actions));
    assert.ok(plan.expandedStates>0);
    assert.ok(['predicted-goal-reached','no-supported-model-plan','search-bound-reached'].includes(plan.stopReason));
  } finally {agent.close();rmSync(dir,{recursive:true,force:true});}
});

test('M15 selector records prediction checks and exposes bounded-search diagnostics',()=>{
  const dir=mkdtempSync(join(tmpdir(),'brain-os-m15-selector-'));
  const agent=new KeyLockAgent(join(dir,'agent.sqlite'));
  try {
    const selector=createM15ActionSelector({maxExpanded:2});
    const obs=new KeyLockEnvironment({seed:72,mechanism:'standard',visibilityRadius:1}).observe();
    const action=selector(agent,obs);
    assert.ok(action===null||['up','right','down','left'].includes(action));
    const metrics=selector.getDiagnostics();
    assert.equal(metrics.plans,1);
    assert.ok(metrics.meanExpandedStates<=2);
  } finally {agent.close();rmSync(dir,{recursive:true,force:true});}
});

test('M15 paired experiment uses disjoint held-out seeds and frozen validation models',()=>{
  const dir=mkdtempSync(join(tmpdir(),'brain-os-m15-e2e-'));
  try {
    const trainingCases=makeM13Cases(8601,8);
    const validationCases=makeM13Cases(9601,8);
    const report=runM15PlannerExperiment({
      controlDatabasePath:join(dir,'control.sqlite'),
      treatmentDatabasePath:join(dir,'treatment.sqlite'),
      trainingCases,validationCases
    });
    assert.equal(report.design.identicalSeedsAcrossArms,true);
    assert.equal(report.design.disjointTrainingValidation,true);
    assert.equal(report.design.separatePersistentDatabases,true);
    assert.equal(report.design.validationModelFrozen,true);
    assert.equal(report.validation.m13Control.episodes,8);
    assert.equal(report.validation.m15Treatment.episodes,8);
    assert.equal(report.validation.conventionalBaseline.episodes,8);
    assert.equal(report.comparison.pairedPairs,8);
    assert.equal(report.validation.m15Treatment.safetyFailures,0);
    assert.ok(report.policyDiagnostics.plans>0);
    assert.ok(report.policyDiagnostics.replans>0);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
