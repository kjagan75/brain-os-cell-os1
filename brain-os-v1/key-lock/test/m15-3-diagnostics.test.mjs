import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createM153EpisodeDiagnostics, recordM153PlanningStep, summarizeM153EpisodeDiagnostics
} from '../src/m15-3-diagnostics.mjs';

const observation = (position={x:1,y:1}) => ({
  position, goal:{x:4,y:1}, grid:['#####','#...#','#.?##','#####']
});

test('M15.3 classifies direct frontier and predictive-plan actions without affecting the agent',()=>{
  const d=createM153EpisodeDiagnostics();
  const agent={lastActionWasFrontier:true,lastActionWasUnsupportedProbe:false,m15LastPlan:{coverageTarget:{kind:'map-frontier'}}};
  recordM153PlanningStep(d,agent,observation(),{deltaX:1,deltaY:0});
  agent.lastActionWasFrontier=false;
  agent.m15LastPlan={actions:['right','right']};
  recordM153PlanningStep(d,agent,observation({x:2,y:1}),{deltaX:1,deltaY:0});
  const result=summarizeM153EpisodeDiagnostics(d);
  assert.equal(result.actions,2);
  assert.equal(result.actionSources['map-frontier-probe'],1);
  assert.equal(result.actionSources['predictive-plan'],1);
  assert.equal(result.goalDistanceDecreases,2);
  assert.ok(result.uniqueObservedTiles>0);
});

test('M15.3 counts goal-distance regressions and revisited positions',()=>{
  const d=createM153EpisodeDiagnostics();
  const agent={m15LastPlan:{actions:['left']}};
  recordM153PlanningStep(d,agent,observation({x:2,y:1}),{deltaX:1,deltaY:0});
  recordM153PlanningStep(d,agent,observation({x:3,y:1}),{deltaX:-1,deltaY:0});
  const result=summarizeM153EpisodeDiagnostics(d);
  assert.equal(result.goalDistanceIncreases,1);
  assert.equal(result.revisitedPositions,1);
  assert.equal(result.uniqueVisitedPositions,2);
});

test('M15.3.4 counts continuity by stable objective identity rather than approach coordinates',()=>{
  const d=createM153EpisodeDiagnostics();
  const agent={m15LastPlan:{coverageTarget:{objectiveId:'transition:.|0|right',
    kind:'missing-transition',x:2,y:1}}};
  recordM153PlanningStep(d,agent,observation({x:1,y:1}),{deltaX:1,deltaY:0});
  agent.m15LastPlan={coverageTarget:{objectiveId:'transition:.|0|right',
    kind:'missing-transition',x:3,y:1}};
  recordM153PlanningStep(d,agent,observation({x:2,y:1}),{deltaX:1,deltaY:0});
  agent.m15LastPlan={coverageTarget:{objectiveId:'transition:.|0|left',
    kind:'missing-transition',x:3,y:1}};
  recordM153PlanningStep(d,agent,observation({x:3,y:1}),{deltaX:0,deltaY:0});
  assert.equal(summarizeM153EpisodeDiagnostics(d).targetSwitches,1);
});
