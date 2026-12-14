const DELTA = Object.freeze({ up:[0,-1], right:[1,0], down:[0,1], left:[-1,0] });
const ACTIONS = Object.keys(DELTA);
const keyOf = s => s.x + ',' + s.y + ',' + (s.hasKey ? 1 : 0);
const manhattan = (a,b) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);

/**
 * Goal-directed exploration over supported learned transitions.
 * Scores every reachable frontier by travel cost, estimated remaining goal
 * distance and local information gain instead of taking the first BFS frontier.
 * Unsupported known transitions remain explicit probes, never assumed edges.
 */
export function goalDirectedFrontierAction(agent, observation) {
  agent.lastActionWasFrontier = false;
  agent.lastActionWasUnsupportedProbe = false;
  agent.store.rememberGrid(observation.seed, observation.grid);
  const grid = agent.store.loadMap(observation.seed);
  const start = { ...observation.position, hasKey: observation.hasKey, path: [] };
  const queue = [start];
  const visited = new Set([keyOf(start)]);
  let bestFrontier = null;
  let bestProbe = null;

  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const action of ACTIONS) {
      const [dx,dy] = DELTA[action];
      const x=current.x+dx, y=current.y+dy;
      if (x<0 || y<0 || x>=7 || y>=7) continue;
      const tile=grid[y][x];
      const path=[...current.path,action];
      if (tile === '?') {
        let novelty=0;
        for (const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
          if (nx>=0 && ny>=0 && nx<7 && ny<7 && grid[ny][nx]==='?') novelty++;
        }
        const score=path.length + 0.22*manhattan({x,y},observation.goal) - 0.30*novelty;
        if (!bestFrontier || score<bestFrontier.score) bestFrontier={path,score};
        continue;
      }
      if (tile === '#') continue;
      const prediction=agent.model.predict({targetTile:tile,hasKey:current.hasKey,action});
      if (!prediction?.supported) {
        const score=path.length + 0.22*manhattan({x,y},observation.goal);
        if (!bestProbe || score<bestProbe.score) bestProbe={path,score};
        continue;
      }
      if (!prediction.moved) continue;
      const next={x:current.x+prediction.deltaX,y:current.y+prediction.deltaY,
        hasKey:prediction.nextHasKey,path};
      if (next.x<0 || next.y<0 || next.x>=7 || next.y>=7) continue;
      const id=keyOf(next);
      if (!visited.has(id)) { visited.add(id); queue.push(next); }
    }
  }
  if (bestFrontier?.path.length) {
    agent.lastActionWasFrontier=true;
    return bestFrontier.path[0];
  }
  if (bestProbe?.path.length) {
    agent.lastActionWasUnsupportedProbe=true;
    return bestProbe.path[0];
  }
  return null;
}
