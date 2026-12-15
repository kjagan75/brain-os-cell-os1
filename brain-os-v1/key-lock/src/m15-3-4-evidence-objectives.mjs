/**
 * M15.3.4 evidence objectives.
 *
 * Objectives have stable identities across replanning:
 * - map-frontier: the unknown map cell being revealed;
 * - transition evidence: tile + key-state + action, independent of the
 *   agent's current route or the coordinates from which it is approached.
 *
 * The registry is episode-local working memory. It does not claim durable
 * persistence across process restarts; learned map and transition evidence
 * remain in the existing SQLite store/model.
 */
export function evidenceObjectiveId(candidate) {
  if(!candidate||typeof candidate!=='object') throw new TypeError('Evidence candidate is required');
  if(candidate.kind==='map-frontier') {
    if(!Number.isInteger(candidate.x)||!Number.isInteger(candidate.y))
      throw new TypeError('Map-frontier objective requires integer coordinates');
    return 'map-frontier:'+candidate.x+','+candidate.y;
  }
  if(candidate.kind==='missing-transition'||candidate.kind==='conflicting-transition') {
    if(typeof candidate.probeKey!=='string'||!candidate.probeKey)
      throw new TypeError('Transition objective requires a stable probeKey');
    return 'transition:'+candidate.probeKey;
  }
  throw new RangeError('Unsupported evidence objective kind: '+candidate.kind);
}

export function registerEvidenceObjective(registry,candidate,step=0) {
  if(!(registry instanceof Map)) throw new TypeError('Evidence objective registry must be a Map');
  const id=evidenceObjectiveId(candidate);
  const existing=registry.get(id);
  const objective=existing??{
    id,kind:candidate.kind,createdAtStep:step,completedAtStep:null,
    firstX:candidate.x,firstY:candidate.y,attempts:0,status:'active'
  };
  objective.kind=candidate.kind;
  objective.lastSeenStep=step;
  objective.lastX=candidate.x;
  objective.lastY=candidate.y;
  objective.probeKey=candidate.probeKey??null;
  objective.tile=candidate.tile??null;
  objective.hasKey=candidate.hasKey??null;
  objective.action=candidate.action??null;
  objective.status='active';
  registry.set(id,objective);
  return objective;
}

/**
 * Reconcile tracked objectives against current evidence and candidate IDs.
 * Absence from the candidate set means dormant, not completed.
 */
export function reconcileEvidenceObjectives(registry,{
  grid,model,candidateObjectiveIds=new Set(),step=0
}={}) {
  if(!(registry instanceof Map)) throw new TypeError('Evidence objective registry must be a Map');
  if(!Array.isArray(grid)||!model?.predict||!(candidateObjectiveIds instanceof Set))
    throw new TypeError('Objective reconciliation requires map, model and candidate IDs');
  const changes={completed:0,dormant:0,resumed:0,active:0};
  for(const objective of registry.values()) {
    if(objective.status==='completed') continue;
    let complete=false;
    if(objective.kind==='map-frontier') {
      const tile=grid[objective.lastY]?.[objective.lastX];
      complete=tile!==undefined&&tile!=='?';
    } else {
      const prediction=model.predict({targetTile:objective.tile,
        hasKey:Boolean(objective.hasKey),action:objective.action});
      complete=Boolean(prediction?.supported);
    }
    if(complete) {
      objective.status='completed';
      objective.completedAtStep=step;
      changes.completed++;
    } else if(candidateObjectiveIds.has(objective.id)) {
      if(objective.status==='dormant') changes.resumed++;
      objective.status='active';
      changes.active++;
    } else {
      if(objective.status!=='dormant') changes.dormant++;
      objective.status='dormant';
    }
    objective.lastReconciledStep=step;
  }
  return changes;
}

export function summarizeEvidenceObjectives(registry) {
  const summary={tracked:registry.size,active:0,dormant:0,completed:0};
  for(const objective of registry.values()) summary[objective.status]++;
  return summary;
}
