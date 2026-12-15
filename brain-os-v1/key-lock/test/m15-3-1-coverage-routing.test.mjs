import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseCoverageProbe} from '../src/m15-2-coverage-planner.mjs';
function fixture(){
 const grid=Array.from({length:7},()=>Array(7).fill('#'));
 for(let y=1;y<6;y++)for(let x=1;x<6;x++)grid[y][x]='.';
 grid[2][3]='?';grid[3][5]='?';
 const observation={seed:15501,position:{x:3,y:3},hasKey:false,goal:{x:5,y:5},grid:grid.map(r=>r.join(''))};
 const agent={store:{rememberGrid(){},loadMap(){return observation.grid;}},model:{predict({action,hasKey}){const d={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]}[action];return {supported:true,moved:true,deltaX:d[0],deltaY:d[1],nextHasKey:hasKey,confidence:1,support:10};}}};
 return {agent,observation};
}
test('M15.3.1 target continuity avoids marginal frontier switching while preserving supported reachability',()=>{
 const {agent,observation}=fixture();
 const baseline=chooseCoverageProbe(agent,observation);
 const retained=chooseCoverageProbe(agent,observation,{previousTarget:{objectiveId:'map-frontier:3,2',kind:'map-frontier',x:3,y:2},targetSwitchCost:2});
 assert.equal(baseline.selected.x,5);
 assert.equal(retained.selected.x,3);
 assert.equal(retained.selected.switchPenalty,0);
});
test('M15.3.1 does not penalize the current target and keeps the original score when no prior target exists',()=>{
 const {agent,observation}=fixture();
 const a=chooseCoverageProbe(agent,observation);
 const b=chooseCoverageProbe(agent,observation,{previousTarget:null,targetSwitchCost:2});
 assert.equal(a.selected.score,b.selected.score);
});
