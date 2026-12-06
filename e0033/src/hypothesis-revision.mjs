const INITIAL = Object.freeze([
  {id:"positive_slope", predict:x=>x},
  {id:"negative_slope", predict:x=>-x}
]);
const DISCOVERY_CANDIDATES = Object.freeze([
  {id:"quadratic", predict:x=>x*x},
  {id:"constant_zero", predict:()=>0}
]);
function rng(seed){let s=seed>>>0;return()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
function normal(random){const u=Math.max(1e-12,random()),v=random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function squaredError(prediction,observed){return (prediction-observed)**2;}
export class HypothesisRevisionAgent {
  constructor({revisionThreshold=0.6}={}){
    if(!Number.isFinite(revisionThreshold)||revisionThreshold<=0)throw new Error("revisionThreshold must be positive");
    this.revisionThreshold=revisionThreshold;
    this.hypotheses=[...INITIAL];
    this.revisionTriggered=false;
    this.trace=[];
  }
  predict(x){return this.hypotheses.map(h=>({hypothesis:h.id,prediction:h.predict(x)}));}
  selectExperiment(){return {x:2,predictions:this.predict(2)};}
  observe(experiment,outcome){
    const before=this.hypotheses.map(h=>({id:h.id,prediction:h.predict(experiment.x),error:Math.abs(h.predict(experiment.x)-outcome)}));
    const bestInitialError=Math.min(...before.map(x=>x.error));
    if(bestInitialError>this.revisionThreshold){
      this.revisionTriggered=true;
      for(const candidate of DISCOVERY_CANDIDATES){
        if(!this.hypotheses.some(h=>h.id===candidate.id))this.hypotheses.push(candidate);
      }
    }
    const scored=this.hypotheses.map(h=>({id:h.id,prediction:h.predict(experiment.x),squaredError:squaredError(h.predict(experiment.x),outcome)})).sort((a,b)=>a.squaredError-b.squaredError);
    const record={
      predictionsBeforeObservation:experiment.predictions,
      selectedExperiment:experiment,
      observedOutcome:outcome,
      initialBestAbsoluteError:bestInitialError,
      revisionTriggered:this.revisionTriggered,
      candidateGeneration:"bounded model grammar: quadratic and constant",
      revisedHypothesisSet:this.hypotheses.map(h=>h.id),
      updatedScores:scored,
      preferredHypothesis:scored[0].id
    };
    this.trace.push(record);
    return record;
  }
}
export function runRevisionEpisode({seed=33001,noiseStd=0.15,revisionThreshold=0.6}={}){
  if(!Number.isInteger(seed))throw new Error("seed must be an integer");
  if(!Number.isFinite(noiseStd)||noiseStd<=0||noiseStd>0.5)throw new Error("noiseStd must be in (0, 0.5]");
  const hiddenIndex=((seed-33001)%4+4)%4;
  const hidden=[...INITIAL,...DISCOVERY_CANDIDATES][hiddenIndex];
  const random=rng(seed);
  const agent=new HypothesisRevisionAgent({revisionThreshold});
  const experiment=agent.selectExperiment();
  const outcome=hidden.predict(experiment.x)+noiseStd*normal(random);
  const record=agent.observe(experiment,outcome);
  const closed=INITIAL.map(h=>({id:h.id,error:squaredError(h.predict(experiment.x),outcome)})).sort((a,b)=>a.error-b.error)[0];
  return {seed,hiddenHypothesis:hidden.id,noiseStd,revisionTriggered:record.revisionTriggered,preferredHypothesis:record.preferredHypothesis,learnedCorrect:record.preferredHypothesis===hidden.id,closedSetPrediction:closed.id,closedSetCorrect:closed.id===hidden.id,trace:record};
}
