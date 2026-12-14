const ACTIONS = Object.freeze(['up', 'right', 'down', 'left']);
const DELTA = Object.freeze({ up:[0,-1], right:[1,0], down:[0,1], left:[-1,0] });
const SIZE = 7;
const stateKey = s => s.x + ',' + s.y + ',' + (s.hasKey ? 1 : 0);

function targetAt(grid, x, y, action) {
  const [dx,dy]=DELTA[action], nx=x+dx, ny=y+dy;
  if(nx<0||ny<0||nx>=SIZE||ny>=SIZE) return '#';
  return grid[ny][nx];
}

function emptySearchDiagnostics() {
  return {boundaryEdges:0,unknownTileEdges:0,knownWallEdges:0,
    missingModelEdges:0,conflictingModelEdges:0,unsupportedModelEdges:0,
    predictedBlockedEdges:0,invalidPredictedPositions:0,acceptedTransitions:0,
    expandedStates:0,frontierRemaining:0};
}

/**
 * Bounded Dijkstra over the learned action-conditioned transition model.
 * M15.1 adds passive diagnostics only: it does not change action selection,
 * costs, confidence thresholds, expansion bounds or fallback behavior.
 */
export function planRiskAware(agent, observation, {
  riskWeight=2.0, supportWeight=0.15, maxExpanded=1000, maxDepth=64
}={}) {
  if(!agent?.model?.predict || !agent?.store?.rememberGrid || !observation?.position ||
     !Array.isArray(observation.grid)) throw new TypeError('M15 requires a KeyLockAgent and observation');
  if(!(riskWeight>=0)||!(supportWeight>=0)||!Number.isInteger(maxExpanded)||maxExpanded<1||
     !Number.isInteger(maxDepth)||maxDepth<1) throw new RangeError('Invalid M15 planning bounds');

  agent.store.rememberGrid(observation.seed,observation.grid);
  const grid=agent.store.loadMap(observation.seed);
  const start={x:observation.position.x,y:observation.position.y,hasKey:observation.hasKey,
    cost:0,steps:0,path:[],transitions:[],confidenceProduct:1};
  const frontier=[start], bestCost=new Map([[stateKey(start),0]]);
  const diagnostics=emptySearchDiagnostics();
  let expanded=0;

  while(frontier.length && expanded<maxExpanded) {
    frontier.sort((a,b)=>a.cost-b.cost || a.steps-b.steps);
    const current=frontier.shift();
    const currentKey=stateKey(current);
    if(current.cost>(bestCost.get(currentKey)??Infinity)+1e-12) continue;
    if(current.x===observation.goal.x && current.y===observation.goal.y && current.hasKey) {
      diagnostics.expandedStates=expanded;
      diagnostics.frontierRemaining=frontier.length;
      return {actions:current.path,firstAction:current.path[0]??null,
        predictedFinalState:{x:current.x,y:current.y,hasKey:current.hasKey},
        firstPrediction:current.transitions[0]??null,
        confidenceProduct:current.confidenceProduct,expectedCost:current.cost,
        expandedStates:expanded,stopReason:'predicted-goal-reached',searchDiagnostics:diagnostics};
    }
    if(current.steps>=maxDepth) continue;
    expanded++;
    for(const action of ACTIONS) {
      const [dx,dy]=DELTA[action], rawX=current.x+dx, rawY=current.y+dy;
      if(rawX<0||rawY<0||rawX>=SIZE||rawY>=SIZE) {
        diagnostics.boundaryEdges++;
        continue;
      }
      const tile=targetAt(grid,current.x,current.y,action);
      if(tile==='?') { diagnostics.unknownTileEdges++; continue; }
      if(tile==='#') { diagnostics.knownWallEdges++; continue; }
      const prediction=agent.model.predict({targetTile:tile,hasKey:current.hasKey,action});
      if(!prediction) { diagnostics.missingModelEdges++; continue; }
      if(!prediction.supported) {
        if(prediction.reason==='conflicting-outcomes') diagnostics.conflictingModelEdges++;
        else diagnostics.unsupportedModelEdges++;
        continue;
      }
      if(!prediction.moved) { diagnostics.predictedBlockedEdges++; continue; }
      const nx=current.x+prediction.deltaX, ny=current.y+prediction.deltaY;
      if(nx<0||ny<0||nx>=SIZE||ny>=SIZE) {
        diagnostics.invalidPredictedPositions++;
        continue;
      }
      diagnostics.acceptedTransitions++;
      const confidence=Math.max(1e-9,Math.min(1,prediction.confidence??0));
      const support=Math.max(1,prediction.support??1);
      const edgeCost=1+riskWeight*(-Math.log(confidence))+supportWeight/Math.sqrt(support);
      const next={x:nx,y:ny,hasKey:Boolean(prediction.nextHasKey),cost:current.cost+edgeCost,
        steps:current.steps+1,path:[...current.path,action],
        transitions:[...current.transitions,{action,from:{x:current.x,y:current.y,hasKey:current.hasKey},
          to:{x:nx,y:ny,hasKey:Boolean(prediction.nextHasKey)},confidence,support}],
        confidenceProduct:current.confidenceProduct*confidence};
      const key=stateKey(next), prior=bestCost.get(key);
      if(prior===undefined||next.cost+1e-12<prior) {
        bestCost.set(key,next.cost);
        frontier.push(next);
      }
    }
  }
  diagnostics.expandedStates=expanded;
  diagnostics.frontierRemaining=frontier.length;
  return {actions:[],firstAction:null,predictedFinalState:null,firstPrediction:null,
    confidenceProduct:0,expectedCost:null,expandedStates:expanded,
    stopReason:frontier.length?'search-bound-reached':'no-supported-model-plan',
    searchDiagnostics:diagnostics};
}

function addCounters(target, source) {
  for(const [key,value] of Object.entries(source??{})) {
    if(typeof value==='number') target[key]=(target[key]??0)+value;
  }
}

function phaseName(observation) { return observation.hasKey ? 'post-key' : 'pre-key'; }

function emptyPhaseDiagnostics() {
  return {plans:0,successfulPlans:0,fallbacks:0,searchBoundReached:0,
    noSupportedModelPlan:0,frontierProbeFallbacks:0,unsupportedProbeFallbacks:0,
    m13ModelPlanFallbacks:0,noActionFallbacks:0,search:emptySearchDiagnostics(),
    fallbackReasons:{}};
}

/**
 * Receding-horizon execution wrapper. Only the first predicted action executes.
 * M15.1 reports phase-specific search failures and the exact M13 fallback mode.
 */
export function createM15ActionSelector(options={}) {
  const diagnostics={plans:0,successfulPlans:0,executedActions:0,replans:0,
    predictionChecks:0,predictionMismatches:0,fallbackActions:0,
    totalPredictedSteps:0,totalExpandedStates:0,search:emptySearchDiagnostics(),
    fallbackReasons:{},phases:{'pre-key':emptyPhaseDiagnostics(),'post-key':emptyPhaseDiagnostics()},
    episodes:{}};
  let previousPrediction=null;
  let previousSeed=null;
  const selector=(agent,observation)=>{
    if(previousSeed!==null && observation.seed!==previousSeed) previousPrediction=null;
    previousSeed=observation.seed;
    const phase=phaseName(observation), phaseStats=diagnostics.phases[phase];
    const episode=diagnostics.episodes[observation.seed]??={
      plans:0,successfulPlans:0,fallbacks:0,frontierProbeFallbacks:0,
      unsupportedProbeFallbacks:0,meanPlanLength:0,search:emptySearchDiagnostics(),
      fallbackReasons:{},'pre-key':{plans:0,fallbacks:0},'post-key':{plans:0,fallbacks:0}
    };
    if(previousPrediction) {
      diagnostics.predictionChecks++;
      const actual=observation.position;
      if(actual.x!==previousPrediction.x||actual.y!==previousPrediction.y||
         Boolean(observation.hasKey)!==previousPrediction.hasKey) diagnostics.predictionMismatches++;
      previousPrediction=null;
    }
    const plan=planRiskAware(agent,observation,options);
    diagnostics.plans++; phaseStats.plans++; episode.plans++;
    diagnostics.totalExpandedStates+=plan.expandedStates;
    addCounters(diagnostics.search,plan.searchDiagnostics);
    addCounters(phaseStats.search,plan.searchDiagnostics);
    addCounters(episode.search,plan.searchDiagnostics);
    if(plan.stopReason==='search-bound-reached') {
      phaseStats.searchBoundReached++;
      phaseStats.fallbackReasons['search-bound-reached']=(phaseStats.fallbackReasons['search-bound-reached']??0)+1;
    }
    if(plan.stopReason==='no-supported-model-plan') {
      phaseStats.noSupportedModelPlan++;
      phaseStats.fallbackReasons['no-supported-model-plan']=(phaseStats.fallbackReasons['no-supported-model-plan']??0)+1;
    }
    if(plan.firstAction) {
      diagnostics.successfulPlans++; phaseStats.successfulPlans++; episode.successfulPlans++;
      diagnostics.executedActions++; diagnostics.totalPredictedSteps+=plan.actions.length;
      previousPrediction=plan.firstPrediction?.to??null;
      diagnostics.replans++;
      agent.m15LastPlan={actions:plan.actions,confidenceProduct:plan.confidenceProduct,
        expectedCost:plan.expectedCost,expandedStates:plan.expandedStates};
      episode.meanPlanLength+=plan.actions.length;
      return plan.firstAction;
    }
    diagnostics.fallbackActions++; phaseStats.fallbacks++; episode.fallbacks++;
    episode.fallbackReasons[plan.stopReason]=(episode.fallbackReasons[plan.stopReason]??0)+1;
    episode[phase].plans++; episode[phase].fallbacks++;
    agent.m15LastPlan={actions:[],stopReason:plan.stopReason,searchDiagnostics:plan.searchDiagnostics};
    const action=agent.nextAction(observation);
    if(agent.lastActionWasFrontier) {
      phaseStats.frontierProbeFallbacks++; episode.frontierProbeFallbacks++;
    } else if(agent.lastActionWasUnsupportedProbe) {
      phaseStats.unsupportedProbeFallbacks++; episode.unsupportedProbeFallbacks++;
    } else if(action) {
      phaseStats.m13ModelPlanFallbacks++;
    } else {
      phaseStats.noActionFallbacks++;
    }
    const fallbackType=agent.lastActionWasFrontier?'frontier-probe':
      agent.lastActionWasUnsupportedProbe?'unsupported-transition-probe':action?'m13-model-plan':'no-action';
    diagnostics.fallbackReasons[fallbackType]=(diagnostics.fallbackReasons[fallbackType]??0)+1;
    phaseStats.fallbackReasons[fallbackType]=(phaseStats.fallbackReasons[fallbackType]??0)+1;
    episode.fallbackReasons[fallbackType]=(episode.fallbackReasons[fallbackType]??0)+1;
    return action;
  };
  selector.getDiagnostics=()=>({
    ...diagnostics,
    meanPredictedPlanLength:diagnostics.successfulPlans?
      diagnostics.totalPredictedSteps/diagnostics.successfulPlans:0,
    meanExpandedStates:diagnostics.plans?diagnostics.totalExpandedStates/diagnostics.plans:0,
    phases:Object.fromEntries(Object.entries(diagnostics.phases).map(([name,value])=>[name,{
      ...value,successRate:value.plans?value.successfulPlans/value.plans:0,
      fallbackRate:value.plans?value.fallbacks/value.plans:0
    }])),
    episodes:Object.fromEntries(Object.entries(diagnostics.episodes).map(([seed,value])=>[seed,{
      ...value,meanPlanLength:value.successfulPlans?value.meanPlanLength/value.successfulPlans:0
    }]))
  });
  return selector;
}
