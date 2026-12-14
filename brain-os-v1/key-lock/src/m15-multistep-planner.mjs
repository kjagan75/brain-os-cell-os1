const ACTIONS = Object.freeze(['up', 'right', 'down', 'left']);
const DELTA = Object.freeze({ up:[0,-1], right:[1,0], down:[0,1], left:[-1,0] });
const SIZE = 7;
const stateKey = s => s.x + ',' + s.y + ',' + (s.hasKey ? 1 : 0);

function targetAt(grid, x, y, action) {
  const [dx,dy]=DELTA[action], nx=x+dx, ny=y+dy;
  if(nx<0||ny<0||nx>=SIZE||ny>=SIZE) return '#';
  return grid[ny][nx];
}

/**
 * Risk-aware multi-step planning over the agent's learned action-conditioned
 * transition model. It searches complete predicted state trajectories, not
 * only the next move. Unsupported/conflicting transitions are never treated
 * as traversable. Confidence and evidence support contribute to path cost.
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
  let expanded=0;

  while(frontier.length && expanded<maxExpanded) {
    frontier.sort((a,b)=>a.cost-b.cost || a.steps-b.steps);
    const current=frontier.shift();
    const currentKey=stateKey(current);
    if(current.cost>(bestCost.get(currentKey)??Infinity)+1e-12) continue;
    if(current.x===observation.goal.x && current.y===observation.goal.y && current.hasKey) {
      return {actions:current.path,firstAction:current.path[0]??null,
        predictedFinalState:{x:current.x,y:current.y,hasKey:current.hasKey},
        firstPrediction:current.transitions[0]??null,
        confidenceProduct:current.confidenceProduct,expectedCost:current.cost,
        expandedStates:expanded,stopReason:'predicted-goal-reached'};
    }
    if(current.steps>=maxDepth) continue;
    expanded++;
    for(const action of ACTIONS) {
      const tile=targetAt(grid,current.x,current.y,action);
      if(tile==='?'||tile==='#') continue;
      const prediction=agent.model.predict({targetTile:tile,hasKey:current.hasKey,action});
      if(!prediction?.supported||!prediction.moved) continue;
      const nx=current.x+prediction.deltaX, ny=current.y+prediction.deltaY;
      if(nx<0||ny<0||nx>=SIZE||ny>=SIZE) continue;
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
  return {actions:[],firstAction:null,predictedFinalState:null,firstPrediction:null,
    confidenceProduct:0,expectedCost:null,expandedStates:expanded,
    stopReason:frontier.length?'search-bound-reached':'no-supported-model-plan'};
}

/**
 * Receding-horizon execution wrapper. The complete sequence is predicted,
 * only its first action is executed, and the next observation is checked
 * against the previous prediction before a fresh plan is computed.
 */
export function createM15ActionSelector(options={}) {
  const diagnostics={plans:0,successfulPlans:0,executedActions:0,replans:0,
    predictionChecks:0,predictionMismatches:0,fallbackActions:0,
    totalPredictedSteps:0,totalExpandedStates:0};
  let previousPrediction=null;
  let previousSeed=null;
  const selector=(agent,observation)=>{
    if(previousSeed!==null && observation.seed!==previousSeed) previousPrediction=null;
    previousSeed=observation.seed;
    if(previousPrediction) {
      diagnostics.predictionChecks++;
      const actual=observation.position;
      if(actual.x!==previousPrediction.x||actual.y!==previousPrediction.y||
         Boolean(observation.hasKey)!==previousPrediction.hasKey) diagnostics.predictionMismatches++;
      previousPrediction=null;
    }
    const plan=planRiskAware(agent,observation,options);
    diagnostics.plans++;
    diagnostics.totalExpandedStates+=plan.expandedStates;
    if(plan.firstAction) {
      diagnostics.successfulPlans++;
      diagnostics.executedActions++;
      diagnostics.totalPredictedSteps+=plan.actions.length;
      previousPrediction=plan.firstPrediction?.to??null;
      diagnostics.replans++;
      agent.m15LastPlan={actions:plan.actions,confidenceProduct:plan.confidenceProduct,
        expectedCost:plan.expectedCost,expandedStates:plan.expandedStates};
      return plan.firstAction;
    }
    diagnostics.fallbackActions++;
    agent.m15LastPlan={actions:[],stopReason:plan.stopReason};
    return agent.nextAction(observation);
  };
  selector.getDiagnostics=()=>({...diagnostics,
    meanPredictedPlanLength:diagnostics.successfulPlans?
      diagnostics.totalPredictedSteps/diagnostics.successfulPlans:0,
    meanExpandedStates:diagnostics.plans?diagnostics.totalExpandedStates/diagnostics.plans:0});
  return selector;
}
