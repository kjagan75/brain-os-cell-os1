import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCoverageProbe} from '../src/m15-2-coverage-planner.mjs';

function fixture() {
  const grid=Array.from({length:7},()=>Array(7).fill('?'));
  return {
    store:{
      rememberGrid(){},
      loadMap(){return grid;}
    },
    model:{predict(){return null;}}
  };
}
const observation={
  seed:1,position:{x:3,y:3},goal:{x:3,y:3},hasKey:false,
  grid:Array.from({length:7},()=>Array(7).fill('?'))
};

test('M15.3.3 reports whether the switch penalty changes the winning candidate',()=>{
  const previousTarget={objectiveId:'map-frontier:4,3',kind:'map-frontier',x:4,y:3};
  const zero=chooseCoverageProbe(fixture(),observation,{previousTarget,targetSwitchCost:0});
  const one=chooseCoverageProbe(fixture(),observation,{previousTarget,targetSwitchCost:1});
  assert.equal(zero.selected.action,'up');
  assert.equal(zero.diagnostics.decision.rankingChanged,false);
  assert.equal(one.selected.action,'right');
  assert.equal(one.diagnostics.decision.hadPreviousTarget,true);
  assert.equal(one.diagnostics.decision.previousTargetCandidatePresent,true);
  assert.equal(one.diagnostics.decision.rankingChanged,true);
  assert.equal(one.diagnostics.decision.selectedPreviousTarget,true);
  assert.ok(one.diagnostics.decision.penaltyEligibleCandidateCount>0);
});

test('M15.3.3 leaves the zero-cost ranking unchanged',()=>{
  const result=chooseCoverageProbe(fixture(),observation,{targetSwitchCost:0});
  assert.equal(result.selected.action,'up');
  assert.equal(result.diagnostics.decision.rankingChanged,false);
  assert.equal(result.diagnostics.decision.hadPreviousTarget,false);
});

test('M15.3.3 reports when the previous target is absent from current candidates',()=>{
  const result=chooseCoverageProbe(fixture(),observation,{
    previousTarget:{kind:'map-frontier',x:0,y:0},targetSwitchCost:1
  });
  assert.equal(result.diagnostics.decision.hadPreviousTarget,true);
  assert.equal(result.diagnostics.decision.previousTargetCandidatePresent,false);
});
