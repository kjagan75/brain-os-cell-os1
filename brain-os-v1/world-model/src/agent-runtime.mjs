import {OnlineWorldModel} from './agent-model.mjs';
import {SqliteMemory} from './sqlite-memory.mjs';
import {ACTIONS,worldTransition,generateExploration} from './agent-world.mjs';
export class BrainAgent{
 constructor(databasePath){this.memory=new SqliteMemory(databasePath);this.model=new OnlineWorldModel(this.memory.loadModel()||{});}
 observe(state,action,actual){const prediction=this.model.predict(state,action),learned=this.model.learn({state,action,next:actual});this.memory.recordExperience({state,action,predicted:prediction,actual,error:actual-prediction});this.memory.saveModel(this.model);return{prediction,error:actual-prediction,updates:this.model.updates};}
 chooseAction(state,goal,actions=ACTIONS){return actions.map(action=>({action,predictedNext:this.model.predict(state,action)})).sort((a,b)=>Math.abs(goal-a.predictedNext)-Math.abs(goal-b.predictedNext))[0];}
 close(){this.memory.close();}
}
export function runEndToEnd({databasePath,explorationSteps=240,goal=0.65,actingSteps=12}){
 const agent=new BrainAgent(databasePath),bootstrapPerformed=agent.model.updates===0,exploration=bootstrapPerformed?generateExploration({steps:explorationSteps}):[];let trainingAbsoluteError=0;
 for(const row of exploration){const result=agent.observe(row.state,row.action,row.next);trainingAbsoluteError+=Math.abs(result.error);}
 let state=0;const actions=[];
 for(let i=0;i<actingSteps;i++){const choice=agent.chooseAction(state,goal),actual=worldTransition(state,choice.action);actions.push({step:i+1,state,goal,action:choice.action,predictedNext:choice.predictedNext,actualNext:actual,predictionError:actual-choice.predictedNext});agent.observe(state,choice.action,actual);state=actual;}
 const result={bootstrapPerformed,explorationSteps:exploration.length,actingSteps,goal,finalState:state,initialGoalDistance:Math.abs(goal),finalGoalDistance:Math.abs(goal-state),trainingMeanAbsoluteError:exploration.length?trainingAbsoluteError/exploration.length:null,modelUpdates:agent.model.updates,parameterCount:agent.model.weights[0].length,persistedExperiences:agent.memory.experienceCount,actionTrace:actions};agent.close();return result;
}
