import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCoverageProbe,createM152ActionSelector} from '../src/m15-2-coverage-planner.mjs';

function fixture({unknown=[],missing=[]}={}) {
  const grid=Array.from({length:7},()=>Array(7).fill('#'));
  for(let y=1;y<6;y++) for(let x=1;x<6;x++) grid[y][x]='.';
  for(const [x,y] of unknown) grid[y][x]='?';
  const observation={seed:501,position:{x:3,y:3},hasKey:false,goal:{x:5,y:5},
    grid:grid.map(row=>row.join(''))};
  const agent={store:{rememberGrid(){},loadMap(){return observation.grid;}},
    model:{predict({targetTile,hasKey,action}){
      if(missing.some(([tile,key,a])=>tile===targetTile&&key===hasKey&&a===action)) return null;
      const delta={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]}[action];
      return {supported:true,moved:true,deltaX:delta[0],deltaY:delta[1],
        nextHasKey:hasKey,confidence:1,support:10};
    }},
    nextAction(){this.fallbackCalled=true;return 'left';}};
  return {agent,observation};
}

test('M15.2.1 chooses a reachable unknown map edge by estimated total goal cost',()=>{
  const {agent,observation}=fixture({unknown:[[3,2],[5,3]]});
  const result=chooseCoverageProbe(agent,observation);
  assert.equal(result.selected.kind,'map-frontier');
  assert.equal(result.action,'right');
  assert.equal(result.selected.x,5);
  assert.equal(result.selected.y,3);
  assert.equal(result.selected.estimatedTotalCost,5);
  assert.ok(result.diagnostics.unknownMapEdges>=2);
});

test('M15.2 selects a known tile with a missing action-conditioned transition',()=>{
  const {agent,observation}=fixture({missing:[['.',false,'right']]});
  const result=chooseCoverageProbe(agent,observation);
  assert.equal(result.selected.kind,'missing-transition');
  assert.equal(result.action,'right');
  assert.ok(result.diagnostics.missingTransitionEdges>0);
});

test('M15.2 never plans through an unsupported transition to reach a farther frontier',()=>{
  const {agent,observation}=fixture({unknown:[[5,3]],missing:[['.',false,'right']]});
  const result=chooseCoverageProbe(agent,observation);
  assert.equal(result.selected.kind,'missing-transition');
  assert.equal(result.action,'right');
  assert.equal(result.selected.x,4);
  assert.equal(result.selected.y,3);
});

test('M15.2 selector prefers a complete supported plan and exposes coverage diagnostics',()=>{
  const {agent,observation}=fixture({unknown:[[3,2]]});
  const selector=createM152ActionSelector();
  const action=selector(agent,observation);
  assert.ok(['up','right','down','left'].includes(action));
  const diagnostics=selector.getDiagnostics();
  assert.equal(diagnostics.plans,1);
  assert.equal(diagnostics.coverageSelections,1);
  assert.ok(diagnostics.unknownMapEdges>0);
  assert.equal(agent.lastActionWasFrontier,true);
});

test('M15.2 does not repeat a transition probe when the validation model cannot learn',()=>{
  const {agent,observation}=fixture({missing:[['.',false,'right']]});
  const first=chooseCoverageProbe(agent,observation);
  assert.equal(first.selected.kind,'missing-transition');
  const excluded=new Set([first.selected.probeKey]);
  const second=chooseCoverageProbe(agent,observation,{excludedProbes:excluded});
  assert.equal(second.selected,null);
});


test('M15.2.1 prefers a slightly farther evidence frontier that reduces estimated remaining goal cost',()=>{
  const {agent,observation}=fixture({unknown:[[3,2],[4,4]]});
  const result=chooseCoverageProbe(agent,observation);
  assert.equal(result.selected.kind,'map-frontier');
  assert.equal(result.action,'down');
  assert.equal(result.selected.x,4);
  assert.equal(result.selected.y,4);
  assert.equal(result.selected.estimatedTotalCost,4);
});
