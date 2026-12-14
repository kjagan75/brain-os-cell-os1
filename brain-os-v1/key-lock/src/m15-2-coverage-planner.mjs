import { ACTIONS } from './key-lock.mjs';
import { planRiskAware } from './m15-multistep-planner.mjs';

const DELTA={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
const SIZE=7;
const key=s=>s.x+','+s.y+','+(s.hasKey?1:0);

/**
 * Coverage-driven fallback for M15.2.
 *
 * It searches only through already observed, model-supported transitions.
 * At reachable states it ranks unknown map edges and known-but-unlearned
 * action contexts by expected information gain per action. It never treats
 * an unsupported transition as traversable and never changes the learned
 * model during planning; the environment feedback path remains authoritative.
 */
export function chooseCoverageProbe(agent,observation,{excludedProbes=new Set(),previousTarget=null,targetSwitchCost=0}={}) {
  if(!agent?.store?.rememberGrid||!agent?.store?.loadMap||!agent?.model?.predict||
     !observation?.position||!Array.isArray(observation.grid))
    throw new TypeError('M15.2 requires a KeyLockAgent and observation');
  agent.store.rememberGrid(observation.seed,observation.grid);
  const grid=agent.store.loadMap(observation.seed);
  const start={x:observation.position.x,y:observation.position.y,
    hasKey:Boolean(observation.hasKey),path:[],firstPrediction:null};
  if(!(targetSwitchCost>=0)) throw new RangeError('targetSwitchCost must be non-negative');
  const queue=[start],visited=new Set([key(start)]),candidates=[];
  const switchPenalty=(kind,x,y)=>previousTarget &&
    (previousTarget.kind!==kind||previousTarget.x!==x||previousTarget.y!==y) ? targetSwitchCost : 0;
  let expanded=0,unknownMapEdges=0,missingTransitionEdges=0,conflictingEdges=0;
  for(let head=0;head<queue.length;head++){
    const current=queue[head]; expanded++;
    for(const action of ACTIONS){
      const [dx,dy]=DELTA[action],x=current.x+dx,y=current.y+dy;
      if(x<0||y<0||x>=SIZE||y>=SIZE) continue;
      const tile=grid[y][x],path=[...current.path,action];
      if(tile==='?'){
        unknownMapEdges++;
        const goalDistance=Math.abs(observation.goal.x-x)+Math.abs(observation.goal.y-y);
        const estimatedTotalCost=path.length+goalDistance;
        candidates.push({path,kind:'map-frontier',informationGain:1.0,
          goalDistance,estimatedTotalCost,score:1.0/(estimatedTotalCost+switchPenalty('map-frontier',x,y)),switchPenalty:switchPenalty('map-frontier',x,y),x,y,action,firstPrediction:current.firstPrediction});
        continue;
      }
      if(tile==='#') continue;
      const prediction=agent.model.predict({targetTile:tile,hasKey:current.hasKey,action});
      if(!prediction){
        missingTransitionEdges++;
        const probeKey=[tile,current.hasKey?1:0,action].join('|');
        if(!excludedProbes.has(probeKey)) {
          const goalDistance=Math.abs(observation.goal.x-x)+Math.abs(observation.goal.y-y);
          const estimatedTotalCost=path.length+goalDistance;
          candidates.push({path,kind:'missing-transition',probeKey,informationGain:0.8,
            goalDistance,estimatedTotalCost,score:0.8/(estimatedTotalCost+switchPenalty('missing-transition',x,y)),switchPenalty:switchPenalty('missing-transition',x,y),x,y,action,firstPrediction:current.firstPrediction});
        }
        continue;
      }
      if(!prediction.supported){
        if(prediction.reason==='conflicting-outcomes'){
          conflictingEdges++;
          const uncertainty=Math.max(0,Math.min(1,1-(prediction.confidence??0)));
          const gain=Math.max(0.05,uncertainty)*Math.min(1,2/Math.max(1,prediction.support??1));
          const probeKey=[tile,current.hasKey?1:0,action].join('|');
          if(!excludedProbes.has(probeKey)) {
            const goalDistance=Math.abs(observation.goal.x-x)+Math.abs(observation.goal.y-y);
            const estimatedTotalCost=path.length+goalDistance;
            candidates.push({path,kind:'conflicting-transition',probeKey,informationGain:gain,
              goalDistance,estimatedTotalCost,score:gain/(estimatedTotalCost+switchPenalty('conflicting-transition',x,y)),switchPenalty:switchPenalty('conflicting-transition',x,y),x,y,action,firstPrediction:current.firstPrediction});
          }
        }
        continue;
      }
      if(!prediction.moved) continue;
      const nx=current.x+prediction.deltaX,ny=current.y+prediction.deltaY;
      if(nx<0||ny<0||nx>=SIZE||ny>=SIZE) continue;
      const next={x:nx,y:ny,hasKey:Boolean(prediction.nextHasKey),path,
        firstPrediction:current.firstPrediction??{x:nx,y:ny,hasKey:Boolean(prediction.nextHasKey)}};
      const state=key(next);
      if(!visited.has(state)){visited.add(state);queue.push(next);}
    }
  }
  candidates.sort((a,b)=>b.score-a.score||a.path.length-b.path.length||
    ACTIONS.indexOf(a.action)-ACTIONS.indexOf(b.action)||a.y-b.y||a.x-b.x);
  const selected=candidates[0]??null;
  return {action:selected?.path[0]??null,selected,diagnostics:{
    reachableStates:expanded,unknownMapEdges,missingTransitionEdges,conflictingEdges,
    candidateCount:candidates.length
  }};
}

export function createM152ActionSelector(options={}) {
  const diagnostics={plans:0,completePlans:0,coverageSelections:0,
    fallbackSelections:0,exhaustedCoverageStops:0,selectedKinds:{},coverageSearches:0,predictionChecks:0,predictionMismatches:0,
    reachableStates:0,unknownMapEdges:0,missingTransitionEdges:0,conflictingEdges:0,
    totalEstimatedCoverageCost:0,meanEstimatedCoverageCost:0};
  let previousPrediction=null,previousSeed=null;
  const attemptedBySeed=new Map();
  const previousTargetBySeed=new Map();
  const targetSwitchCost=options.targetSwitchCost??0;
  const selector=(agent,observation)=>{
    agent.lastActionWasFrontier=false;
    agent.lastActionWasUnsupportedProbe=false;
    if(previousSeed!==null&&observation.seed!==previousSeed) previousPrediction=null;
    previousSeed=observation.seed;
    if(previousPrediction){
      diagnostics.predictionChecks++;
      if(observation.position.x!==previousPrediction.x||observation.position.y!==previousPrediction.y||
         Boolean(observation.hasKey)!==previousPrediction.hasKey) diagnostics.predictionMismatches++;
      previousPrediction=null;
    }
    const plan=planRiskAware(agent,observation,options);
    diagnostics.plans++;
    if(plan.firstAction){
      diagnostics.completePlans++;
      previousPrediction=plan.firstPrediction?.to??null;
      previousTargetBySeed.delete(observation.seed);
      agent.m15LastPlan={actions:plan.actions,confidenceProduct:plan.confidenceProduct,
        expectedCost:plan.expectedCost,expandedStates:plan.expandedStates};
      return plan.firstAction;
    }
    const attempted=attemptedBySeed.get(observation.seed)??new Set();
    attemptedBySeed.set(observation.seed,attempted);
    const coverage=chooseCoverageProbe(agent,observation,{excludedProbes:attempted,
      previousTarget:previousTargetBySeed.get(observation.seed)??null,targetSwitchCost});
    diagnostics.coverageSearches++;
    for(const field of ['reachableStates','unknownMapEdges','missingTransitionEdges','conflictingEdges'])
      diagnostics[field]+=coverage.diagnostics[field];
    if(coverage.action){
      diagnostics.coverageSelections++;
      diagnostics.totalEstimatedCoverageCost+=coverage.selected.estimatedTotalCost;
      diagnostics.meanEstimatedCoverageCost=diagnostics.totalEstimatedCoverageCost/diagnostics.coverageSelections;
      const kind=coverage.selected.kind;
      const selectedTarget={kind,x:coverage.selected.x,y:coverage.selected.y};
      previousTargetBySeed.set(observation.seed,selectedTarget);
      if(kind!=='map-frontier'&&coverage.selected.path.length===1&&coverage.selected.probeKey)
        attempted.add(coverage.selected.probeKey);
      previousPrediction=coverage.selected.path.length>1?coverage.selected.firstPrediction:null;
      diagnostics.selectedKinds[kind]=(diagnostics.selectedKinds[kind]??0)+1;
      agent.m15LastPlan={actions:[],stopReason:plan.stopReason,
        coverageTarget:{...selectedTarget,switchPenalty:coverage.selected.switchPenalty??0},
        coverageDiagnostics:coverage.diagnostics};
      agent.lastActionWasFrontier=coverage.selected.path.length===1&&kind==='map-frontier';
      agent.lastActionWasUnsupportedProbe=coverage.selected.path.length===1&&kind!=='map-frontier';
      return coverage.action;
    }
    if(attempted.size){
      diagnostics.exhaustedCoverageStops++;
      agent.m15LastPlan={actions:[],stopReason:plan.stopReason,coverageExhausted:true,
        coverageDiagnostics:coverage.diagnostics};
      return null;
    }
    diagnostics.fallbackSelections++;
    agent.m15LastPlan={actions:[],stopReason:plan.stopReason,
      coverageDiagnostics:coverage.diagnostics};
    return agent.nextAction(observation);
  };
  selector.getDiagnostics=()=>({...diagnostics,selectedKinds:{...diagnostics.selectedKinds}});
  return selector;
}
