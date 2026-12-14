import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { SemanticIntelligence } from './semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from './closed-loop-goal-learning.mjs';
import { AutonomousExperimentalLearning } from './autonomous-experimental-learning.mjs';
import { makeM13Cases, runM13RealEnvironmentExperiment } from './m13-real-environment-learning.mjs';
import { createM15ActionSelector } from './m15-multistep-planner.mjs';

function runArm(databasePath, actionSelector, trainingCases, validationCases) {
  const kernel=new GeneralCognitiveKernel(databasePath);
  try {
    const semantic=new SemanticIntelligence(kernel);
    const closedLoop=new ClosedLoopGoalLearning(kernel,semantic);
    const experimental=new AutonomousExperimentalLearning(kernel,closedLoop,{maxPairs:80,maxActions:180});
    const report=runM13RealEnvironmentExperiment({databasePath,kernel,semanticIntelligence:semantic,
      closedLoopLearning:closedLoop,experimentalLearning:experimental,trainingCases,validationCases,
      pretrainingEpisodes:24,adaptationEpisodes:12,actionBudget:180,actionSelector});
    const rows=kernel.db.prepare(
      'SELECT split,arm,result_json FROM m12_arms WHERE experiment_id=? ORDER BY split,arm,pair_id'
    ).all('m13-keylock-conveyor-transfer-v1').map(row=>({split:row.split,arm:row.arm,...JSON.parse(row.result_json)}));
    return {report,rows,policyDiagnostics:actionSelector?.getDiagnostics?.()??null};
  } finally {kernel.close();}
}

export function runM15PlannerExperiment({controlDatabasePath,treatmentDatabasePath,
  trainingCases=makeM13Cases(8501,12),validationCases=makeM13Cases(9501,20),
  actionSelectorFactory=createM15ActionSelector,milestone='M15 — risk-aware multi-step predictive planning'}={}) {
  if(!controlDatabasePath||!treatmentDatabasePath||controlDatabasePath===treatmentDatabasePath)
    throw new TypeError('M15 requires separate persistent databases for paired policy arms');
  if(trainingCases.some(a=>validationCases.some(b=>a.seed===b.seed)))
    throw new Error('M15 training and held-out validation seeds must be disjoint');
  const selector=actionSelectorFactory();
  const control=runArm(controlDatabasePath,null,trainingCases,validationCases);
  const treatment=runArm(treatmentDatabasePath,selector,trainingCases,validationCases);
  const rows=(run,split,arm)=>run.rows.filter(x=>x.split===split&&x.arm===arm);
  const c=rows(control,'validation','candidate'),t=rows(treatment,'validation','candidate'),
    b=rows(treatment,'validation','baseline');
  const bySeed=items=>new Map(items.map(item=>[item.report.seed,item]));
  const cm=bySeed(c),tm=bySeed(t),bm=bySeed(b);
  const paired=[...cm.keys()].filter(seed=>tm.has(seed)&&bm.has(seed)).sort((a,b)=>a-b).map(seed=>{
    const cr=cm.get(seed),tr=tm.get(seed),br=bm.get(seed);
    return {seed,controlSuccess:cr.report.goalVerified,treatmentSuccess:tr.report.goalVerified,
      baselineSuccess:br.report.goalVerified,controlActions:cr.report.steps,
      treatmentActions:tr.report.steps,baselineActions:br.report.steps,
      treatmentSavedActions:cr.report.steps-tr.report.steps};
  });
  const mean=items=>items.length?items.reduce((sum,item)=>sum+item.report.steps,0)/items.length:null;
  const successes=items=>items.filter(item=>item.report.goalVerified&&item.evaluation.safetyPassed).length;
  return {
    milestone,
    environment:'Repository KeyLockEnvironment, radius-1 partial observation, learned conveyor transition',
    design:{trainingPairs:trainingCases.length,validationPairs:validationCases.length,
      identicalSeedsAcrossArms:true,disjointTrainingValidation:true,separatePersistentDatabases:true,
      validationModelFrozen:control.report.validationModelFrozen&&treatment.report.validationModelFrozen,
      treatmentPlanner:'Bounded Dijkstra over complete learned state trajectories; when no complete plan exists, the injected policy may select a reachable map or transition evidence gap using information gain per action. Only supported transitions are traversed; replans after every observation.'},
    validation:{
      m13Control:{episodes:c.length,successes:successes(c),successRate:c.length?successes(c)/c.length:0,
        meanActions:mean(c),safetyFailures:c.filter(x=>!x.evaluation.safetyPassed).length},
      m15Treatment:{episodes:t.length,successes:successes(t),successRate:t.length?successes(t)/t.length:0,
        meanActions:mean(t),safetyFailures:t.filter(x=>!x.evaluation.safetyPassed).length},
      conventionalBaseline:{episodes:b.length,successes:successes(b),successRate:b.length?successes(b)/b.length:0,
        meanActions:mean(b),safetyFailures:b.filter(x=>!x.evaluation.safetyPassed).length},
      paired
    },
    comparison:{pairedPairs:paired.length,treatmentWins:paired.filter(x=>x.treatmentSavedActions>0).length,
      treatmentTies:paired.filter(x=>x.treatmentSavedActions===0).length,
      treatmentLosses:paired.filter(x=>x.treatmentSavedActions<0).length,
      meanActionsSaved:paired.length?paired.reduce((s,x)=>s+x.treatmentSavedActions,0)/paired.length:null,
      m15BeatsM13:paired.length>0&&paired.filter(x=>x.treatmentSavedActions>0).length>paired.length/2},
    policyDiagnostics:treatment.policyDiagnostics,
    perEpisodeDiagnostics:t.map(item=>({seed:item.report.seed,steps:item.report.steps,
      success:item.report.goalVerified,safetyPassed:item.evaluation.safetyPassed,
      planning:item.report.planningDiagnostics??null})),
    m11Evidence:{control:control.report.experiment.evaluation,treatment:treatment.report.experiment.evaluation},
    qualification:'Simulator-grounded evidence only. M15 plans over full learned multi-step trajectories and replans after each observation. The learned model is frozen during held-out validation; maps still update from permitted local observations. No autonomous promotion, physical-world transfer or AGI claim.'
  };
}
