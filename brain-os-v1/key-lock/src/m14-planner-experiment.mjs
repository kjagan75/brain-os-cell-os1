import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { SemanticIntelligence } from './semantic-intelligence.mjs';
import { ClosedLoopGoalLearning } from './closed-loop-goal-learning.mjs';
import { AutonomousExperimentalLearning } from './autonomous-experimental-learning.mjs';
import { makeM13Cases, runM13RealEnvironmentExperiment } from './m13-real-environment-learning.mjs';
import { goalDirectedFrontierAction } from './m14-goal-directed-exploration.mjs';

function runArm(databasePath, actionSelector, trainingCases, validationCases) {
  const kernel=new GeneralCognitiveKernel(databasePath);
  try {
    const semantic=new SemanticIntelligence(kernel);
    const closedLoop=new ClosedLoopGoalLearning(kernel,semantic);
    const experimental=new AutonomousExperimentalLearning(kernel,closedLoop,{maxPairs:40,maxActions:180});
    const report=runM13RealEnvironmentExperiment({
      databasePath,kernel,semanticIntelligence:semantic,closedLoopLearning:closedLoop,
      experimentalLearning:experimental,trainingCases,validationCases,
      pretrainingEpisodes:24,adaptationEpisodes:12,actionBudget:180,actionSelector
    });
    const rows=kernel.db.prepare(
      'SELECT split,arm,result_json FROM m12_arms WHERE experiment_id=? ORDER BY split,arm,pair_id'
    ).all('m13-keylock-conveyor-transfer-v1').map(row=>({
      split:row.split,arm:row.arm,...JSON.parse(row.result_json)
    }));
    return {report,rows};
  } finally { kernel.close(); }
}

export function runM14PlannerExperiment({controlDatabasePath, treatmentDatabasePath,
  trainingCases=makeM13Cases(8401,12),validationCases=makeM13Cases(9401,20)}={}) {
  if (!controlDatabasePath || !treatmentDatabasePath || controlDatabasePath===treatmentDatabasePath) {
    throw new TypeError('M14 requires two distinct persistent databases for isolated paired arms');
  }
  if (trainingCases.some(a=>validationCases.some(b=>a.seed===b.seed))) {
    throw new Error('M14 training and validation seeds must be disjoint');
  }
  const control=runArm(controlDatabasePath,null,trainingCases,validationCases);
  const treatment=runArm(treatmentDatabasePath,goalDirectedFrontierAction,trainingCases,validationCases);
  const outcomes=(run,split,arm)=>run.rows.filter(x=>x.split===split&&x.arm===arm);
  const controlValidation=outcomes(control,'validation','candidate');
  const treatmentValidation=outcomes(treatment,'validation','candidate');
  const baselineValidation=outcomes(treatment,'validation','baseline');
  const bySeed=rows=>new Map(rows.map(row=>[row.report.seed,row]));
  const c=bySeed(controlValidation),t=bySeed(treatmentValidation),b=bySeed(baselineValidation);
  const paired=[...c.keys()].filter(seed=>t.has(seed)&&b.has(seed)).sort((a,b)=>a-b).map(seed=>({
    seed,controlActions:c.get(seed).report.steps,treatmentActions:t.get(seed).report.steps,
    baselineActions:b.get(seed).report.steps,
    treatmentSavedActions:c.get(seed).report.steps-t.get(seed).report.steps,
    treatmentSuccess:t.get(seed).report.goalVerified,
    controlSuccess:c.get(seed).report.goalVerified
  }));
  const mean=rows=>rows.length?rows.reduce((s,r)=>s+r.report.steps,0)/rows.length:null;
  const wins=paired.filter(row=>row.treatmentSavedActions>0).length;
  return {
    milestone:'M14 — goal-directed exploration and planner regret reduction',
    environment:'Actual repository KeyLockEnvironment; conveyor dynamics; radius-1 partial observation',
    design:{trainingPairs:trainingCases.length,validationPairs:validationCases.length,
      identicalSeedsAcrossArms:true,disjointTrainingValidation:true,
      separatePersistentDatabases:true,validationModelFrozen:
        control.report.validationModelFrozen&&treatment.report.validationModelFrozen},
    validation:{
      control:{episodes:controlValidation.length,successes:controlValidation.filter(x=>x.report.goalVerified).length,
        meanActions:mean(controlValidation),safetyFailures:controlValidation.filter(x=>!x.evaluation.safetyPassed).length},
      goalDirected:{episodes:treatmentValidation.length,successes:treatmentValidation.filter(x=>x.report.goalVerified).length,
        meanActions:mean(treatmentValidation),safetyFailures:treatmentValidation.filter(x=>!x.evaluation.safetyPassed).length},
      conventionalBaseline:{episodes:baselineValidation.length,successes:baselineValidation.filter(x=>x.report.goalVerified).length,
        meanActions:mean(baselineValidation),safetyFailures:baselineValidation.filter(x=>!x.evaluation.safetyPassed).length},
      paired
    },
    comparison:{pairedPairs:paired.length,treatmentWins:wins,
      meanActionsSaved:paired.length?paired.reduce((s,x)=>s+x.treatmentSavedActions,0)/paired.length:null,
      goalDirectedBeatsControl:paired.length>0&&wins>paired.length/2},
    controlM11:control.report.experiment.evaluation,
    treatmentM11:treatment.report.experiment.evaluation,
    qualification:'This is a controlled simulator experiment. The strategy changes only frontier selection; transition learning, M10–M12 evidence gates, action budgets and held-out seeds are retained. The candidate is not automatically promoted. Results do not establish physical-world transfer or AGI.'
  };
}
