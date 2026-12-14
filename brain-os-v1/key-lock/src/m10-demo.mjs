import { resolve } from 'node:path';
import { GeneralCognitiveKernel } from './general-cognitive-kernel.mjs';
import { SemanticIntelligence } from './semantic-intelligence.mjs';

const kernel=new GeneralCognitiveKernel(resolve(process.env.BRAIN_OS_M10_DB??'./brain-os-m10.sqlite'));
try{
  const m10=new SemanticIntelligence(kernel);
  for(let i=0;i<8;i++){
    const success=i>=4;
    m10.recordExample('resource-delivery',{
      cargoDelivered:success,energyRemaining:success?30+i:5+i,routeSecure:true,destinationReached:success
    },{episodeId:'delivery-'+i,outcome:success?'success':'failure'});
  }
  m10.recordTransition('resource-delivery',{motorReady:false,distance:0,energy:10},{motorReady:true,distance:1,energy:9});
  console.log(JSON.stringify({
    concepts:m10.concepts('resource-delivery',{cargoDelivered:true,energyRemaining:35,routeSecure:true,destinationReached:true}),
    learnedRelations:m10.relations('resource-delivery'),
    proposedGoals:m10.proposeGoals('resource-delivery'),
    qualification:'Outcome labels are supplied by the evaluator. Proposals are hypotheses, not verified goals or autonomous natural-language understanding.'
  },null,2));
}finally{kernel.close();}
