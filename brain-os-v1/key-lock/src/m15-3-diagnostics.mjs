const POSITION_KEY = (position) => position.x + ',' + position.y;

/** Create passive per-episode telemetry; this never participates in action selection. */
export function createM153EpisodeDiagnostics() {
  return {
    actions: 0,
    actionSources: {},
    uniqueObservedTiles: 0,
    goalDistanceDecreases: 0,
    goalDistanceIncreases: 0,
    goalDistanceUnchanged: 0,
    revisitedPositions: 0,
    targetDistanceDecreases: 0,
    targetDistanceIncreases: 0,
    targetDistanceUnchanged: 0,
    targetDistanceMeasured: 0,
    targetSwitches: 0,
    lastCoverageTarget: null,
    observedTiles: new Set(),
    visitedPositions: new Set()
  };
}

/** Record one completed environment step using only the public observation and result. */
export function recordM153PlanningStep(diagnostics, agent, observation, result) {
  if (!diagnostics || !observation?.position || !observation?.goal || !result)
    throw new TypeError('M15.3 telemetry requires an observation and completed step');
  const target = agent?.m15LastPlan?.coverageTarget;
  let source = 'fallback';
  if(target && Number.isFinite(target.x) && Number.isFinite(target.y)) {
    const previous=diagnostics.lastCoverageTarget;
    const targetIdentity=target.objectiveId??(target.kind+':'+target.x+','+target.y);
    const previousIdentity=previous?.objectiveId??(previous?.kind+':'+previous?.x+','+previous?.y);
    if(previous && previousIdentity!==targetIdentity) diagnostics.targetSwitches++;
    diagnostics.lastCoverageTarget={objectiveId:target.objectiveId??null,
      kind:target.kind,x:target.x,y:target.y};
  } else diagnostics.lastCoverageTarget=null;
  if (agent?.lastActionWasFrontier) source = 'map-frontier-probe';
  else if (agent?.lastActionWasUnsupportedProbe) source = 'transition-evidence-probe';
  else if (target?.kind === 'map-frontier') source = 'map-frontier-transit';
  else if (target) source = 'transition-evidence-transit';
  else if (Array.isArray(agent?.m15LastPlan?.actions) && agent.m15LastPlan.actions.length)
    source = 'predictive-plan';
  if(target && Number.isFinite(target.x) && Number.isFinite(target.y)) {
    const beforeTarget=Math.abs(target.x-observation.position.x)+Math.abs(target.y-observation.position.y);
    const nextPosition={x:observation.position.x+(Number.isFinite(result.deltaX)?result.deltaX:0),
      y:observation.position.y+(Number.isFinite(result.deltaY)?result.deltaY:0)};
    const afterTarget=Math.abs(target.x-nextPosition.x)+Math.abs(target.y-nextPosition.y);
    diagnostics.targetDistanceMeasured++;
    if(afterTarget<beforeTarget) diagnostics.targetDistanceDecreases++;
    else if(afterTarget>beforeTarget) diagnostics.targetDistanceIncreases++;
    else diagnostics.targetDistanceUnchanged++;
  }
  diagnostics.actions++;
  diagnostics.actionSources[source] = (diagnostics.actionSources[source] ?? 0) + 1;

  if (Array.isArray(observation.grid)) {
    for (let y = 0; y < observation.grid.length; y++) {
      const row = observation.grid[y];
      const width = typeof row === 'string' ? row.length : row.length;
      for (let x = 0; x < width; x++) {
        const tile = typeof row === 'string' ? row[x] : row[x];
        if (tile !== '?') diagnostics.observedTiles.add(x + ',' + y);
      }
    }
  }
  diagnostics.uniqueObservedTiles = diagnostics.observedTiles.size;

  const before = Math.abs(observation.goal.x - observation.position.x) +
    Math.abs(observation.goal.y - observation.position.y);
  const next = {
    x: observation.position.x + (Number.isFinite(result.deltaX) ? result.deltaX : 0),
    y: observation.position.y + (Number.isFinite(result.deltaY) ? result.deltaY : 0)
  };
  const after = Math.abs(observation.goal.x - next.x) + Math.abs(observation.goal.y - next.y);
  if (after < before) diagnostics.goalDistanceDecreases++;
  else if (after > before) diagnostics.goalDistanceIncreases++;
  else diagnostics.goalDistanceUnchanged++;
  diagnostics.visitedPositions.add(POSITION_KEY(observation.position));
  const nextKey = POSITION_KEY(next);
  if (diagnostics.visitedPositions.has(nextKey)) diagnostics.revisitedPositions++;
  diagnostics.visitedPositions.add(nextKey);
}

export function summarizeM153EpisodeDiagnostics(diagnostics) {
  if (!diagnostics) return null;
  const { observedTiles, visitedPositions, ...summary } = diagnostics;
  return { ...summary, uniqueVisitedPositions: visitedPositions.size };
}
