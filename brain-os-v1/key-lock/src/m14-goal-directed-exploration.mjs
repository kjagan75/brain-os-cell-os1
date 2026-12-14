const DELTA = Object.freeze({ up:[0,-1], right:[1,0], down:[0,1], left:[-1,0] });
const ACTIONS = Object.keys(DELTA);
const keyOf = s => s.x + ',' + s.y + ',' + (s.hasKey ? 1 : 0);
const manhattan = (a,b) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);

function pathToCommittedFrontier(agent, observation, grid, target) {
  const start={...observation.position,hasKey:observation.hasKey,path:[]};
  const queue=[start],visited=new Set([keyOf(start)]);
  for(let head=0;head<queue.length;head++){
    const current=queue[head];
    for(const action of ACTIONS){
      const [dx,dy]=DELTA[action],x=current.x+dx,y=current.y+dy;
      if(x<0||y<0||x>=7||y>=7)continue;
      if(x===target.x&&y===target.y&&grid[y][x]==='?')return [...current.path,action];
      const tile=grid[y][x];
      if(tile==='?'||tile==='#')continue;
      const prediction=agent.model.predict({targetTile:tile,hasKey:current.hasKey,action});
      if(!prediction?.supported||!prediction.moved)continue;
      const next={x:current.x+prediction.deltaX,y:current.y+prediction.deltaY,
        hasKey:prediction.nextHasKey,path:[...current.path,action]};
      if(next.x<0||next.y<0||next.x>=7||next.y>=7)continue;
      const id=keyOf(next);
      if(!visited.has(id)){visited.add(id);queue.push(next);}
    }
  }
  return null;
}

/**
 * Goal-directed exploration with commitment to one frontier until it is
 * observed. Before key acquisition, goal distance is deliberately not used:
 * the key is the prerequisite subgoal and the goal coordinate can mislead
 * exploration away from it. After key acquisition, goal distance guides search.
 */
export function goalDirectedFrontierAction(agent, observation) {
  agent.lastActionWasFrontier=false;
  agent.lastActionWasUnsupportedProbe=false;
  // Before key acquisition, preserve M13's empirically stronger exploration
  // policy. Goal-directed routing is only used for the post-key subgoal.
  if (!observation.hasKey) {
    agent.m14CommittedFrontier=null;
    return agent.nextAction(observation);
  }
  agent.store.rememberGrid(observation.seed,observation.grid);
  const grid=agent.store.loadMap(observation.seed);
  const committed=agent.m14CommittedFrontier;
  if(committed?.seed===observation.seed){
    if(grid[committed.y]?.[committed.x]==='?'){
      const path=pathToCommittedFrontier(agent,observation,grid,committed);
      if(path?.length){agent.lastActionWasFrontier=true;return path[0];}
    }
    agent.m14CommittedFrontier=null;
  }

  const start={...observation.position,hasKey:observation.hasKey,path:[]};
  const queue=[start],visited=new Set([keyOf(start)]);
  let bestFrontier=null,bestProbe=null;
  for(let head=0;head<queue.length;head++){
    const current=queue[head];
    for(const action of ACTIONS){
      const [dx,dy]=DELTA[action],x=current.x+dx,y=current.y+dy;
      if(x<0||y<0||x>=7||y>=7)continue;
      const tile=grid[y][x],path=[...current.path,action];
      if(tile==='?'){
        let novelty=0;
        for(const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
          if(nx>=0&&ny>=0&&nx<7&&ny<7&&grid[ny][nx]==='?')novelty++;
        }
        const goalCost=observation.hasKey?0.35*manhattan({x,y},observation.goal):0;
        const score=path.length+goalCost-0.30*novelty;
        if(!bestFrontier||score<bestFrontier.score)bestFrontier={path,score,target:{x,y}};
        continue;
      }
      if(tile==='#')continue;
      const prediction=agent.model.predict({targetTile:tile,hasKey:current.hasKey,action});
      if(!prediction?.supported){
        const score=path.length+0.35*manhattan({x,y},observation.goal);
        if(!bestProbe||score<bestProbe.score)bestProbe={path,score};
        continue;
      }
      if(!prediction.moved)continue;
      const next={x:current.x+prediction.deltaX,y:current.y+prediction.deltaY,
        hasKey:prediction.nextHasKey,path};
      if(next.x<0||next.y<0||next.x>=7||next.y>=7)continue;
      const id=keyOf(next);
      if(!visited.has(id)){visited.add(id);queue.push(next);}
    }
  }
  if(bestFrontier?.path.length){
    agent.m14CommittedFrontier={seed:observation.seed,...bestFrontier.target};
    agent.lastActionWasFrontier=true;
    return bestFrontier.path[0];
  }
  // Reuse M13's calibrated unsupported-transition probe ordering when no
  // unknown frontier is reachable; the heuristic must not invent a new probe.
  return agent.nextAction(observation);
}
