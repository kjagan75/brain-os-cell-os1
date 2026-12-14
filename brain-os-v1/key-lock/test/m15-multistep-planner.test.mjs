import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {KeyLockAgent,KeyLockEnvironment} from '../src/key-lock.mjs';
import {planRiskAware,createM15ActionSelector} from '../src/m15-multistep-planner.mjs';
import {makeM13Cases} from '../src/m13-real-environment-learning.mjs';
import {runM15PlannerExperiment} from '../src/m15-planner-experiment.mjs';

test('M15 predicts a complete key-door-goal sequence from action-conditioned transitions',()=>{
  const grid=Array.from({length:7},()=> '#######'.split(''));
  grid[6][0]='.'; grid[6][1]='K'; grid[5][1]='D'; grid[4][1]='G';
  const observation={seed:71,position:{x:0,y:6},hasKey:false,goal:{x:1,y:4},
    grid:grid.map(row=>row.join(''))};
  const fakeAgent={
    store:{rememberGrid(){},loadMap(){return observation.grid;}},
    model:{predict({targetTile,hasKey,action}){
      if(targetTile==='#') return {supported:false};
      if(targetTile==='D'&&!hasKey) return {supported:true,moved:false,confidence:1,support:20,nextHasKey:false};
      const delta={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]}[action];
      return {supported:true,moved:true,deltaX:delta[0],deltaY:delta[1],
        nextHasKey:hasKey||targetTile==='K',confidence:0.99,support:20};
    }}
  };
  const plan=planRiskAware(fakeAgent,observation);
  assert.equal(plan.stopReason,'predicted-goal-reached');
  assert.deepEqual(plan.actions,['right','up','up']);
  assert.deepEqual(plan.predictedFinalState,{x:1,y:4,hasKey:true});
  assert.ok(plan.confidenceProduct>0.9);
  assert.equal(plan.firstAction,'right');
});

test('M15 selector exposes bounded-search diagnostics and uses safe fallback',()=>{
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
    assert.ok(metrics.fallbackActions<=1);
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


test('M15.1 attributes incomplete search to unknown map edges versus missing model support',()=>{
  const observation={seed:73,position:{x:3,y:3},hasKey:false,goal:{x:6,y:6},
    grid:Array.from({length:7},()=> '???????')};
  const agent={store:{rememberGrid(){},loadMap(){return observation.grid;}},
    model:{predict(){throw new Error('unknown map cells must not be sent to the transition model');}}};
  const result=planRiskAware(agent,observation);
  assert.equal(result.stopReason,'no-supported-model-plan');
  assert.equal(result.searchDiagnostics.unknownTileEdges,4);
  assert.equal(result.searchDiagnostics.missingModelEdges,0);
  assert.equal(result.searchDiagnostics.expandedStates,1);
});

test('M15.1 reports pre-key and post-key fallback modes separately',()=>{
  const observation={seed:74,position:{x:3,y:3},hasKey:false,goal:{x:6,y:6},
    grid:Array.from({length:7},()=> '???????')};
  const agent={store:{rememberGrid(){},loadMap(){return observation.grid;}},
    model:{predict(){return null;}},
    nextAction(){this.lastActionWasFrontier=true;this.lastActionWasUnsupportedProbe=false;return 'right';}};
  const selector=createM15ActionSelector();
  selector(agent,observation);
  selector(agent,{...observation,hasKey:true});
  const metrics=selector.getDiagnostics();
  assert.equal(metrics.plans,2);
  assert.equal(metrics.fallbackActions,2);
  assert.equal(metrics.phases['pre-key'].frontierProbeFallbacks,1);
  assert.equal(metrics.phases['post-key'].frontierProbeFallbacks,1);
  assert.equal(metrics.phases['pre-key'].search.unknownTileEdges,4);
  assert.equal(metrics.phases['post-key'].search.unknownTileEdges,4);
  assert.equal(metrics.fallbackReasons['frontier-probe'],2);
});
