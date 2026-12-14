/** Paired comparison of target-switch cost 0 versus cost 1. */
export function compareM1532Ablation(zeroCost, oneCost) {
  const zero=zeroCost?.perEpisodeDiagnostics??[], one=oneCost?.perEpisodeDiagnostics??[];
  const zm=new Map(zero.map(x=>[x.seed,x])), om=new Map(one.map(x=>[x.seed,x]));
  const seeds=[...zm.keys()].filter(seed=>om.has(seed)).sort((a,b)=>a-b);
  if(!seeds.length || seeds.length!==zm.size || seeds.length!==om.size)
    throw new Error('M15.3.2 requires identical, complete held-out seed sets');
  const paired=seeds.map(seed=>{
    const a=zm.get(seed),b=om.get(seed);
    return {seed,zeroActions:a.steps,oneActions:b.steps,actionsSaved:a.steps-b.steps,
      zeroSuccess:a.success,oneSuccess:b.success,zeroSafety:a.safetyPassed,oneSafety:b.safetyPassed};
  });
  const mean=xs=>xs.length?xs.reduce((s,x)=>s+x.steps,0)/xs.length:null;
  const sum=(xs,key)=>xs.reduce((s,x)=>s+(x.planning?.[key]??0),0);
  const costOneWins=paired.filter(x=>x.actionsSaved>0).length;
  const ties=paired.filter(x=>x.actionsSaved===0).length;
  const costZeroWins=paired.filter(x=>x.actionsSaved<0).length;
  const zeroFailures=zero.filter(x=>!x.safetyPassed).length;
  const oneFailures=one.filter(x=>!x.safetyPassed).length;
  const outcomeRegressions=paired.filter(x=>(x.zeroSuccess&&!x.oneSuccess)||(x.zeroSafety&&!x.oneSafety)).length;
  const zeroPredictionMismatches=zeroCost.policyDiagnostics?.predictionMismatches??null;
  const onePredictionMismatches=oneCost.policyDiagnostics?.predictionMismatches??null;
  const targetSwitchesZero=sum(zero,'targetSwitches'),targetSwitchesOne=sum(one,'targetSwitches');
  const meanSaved=paired.reduce((s,x)=>s+x.actionsSaved,0)/paired.length;
  return {
    pairedSeeds:seeds.length,paired,
    zeroCost:{meanActions:mean(zero),successes:zero.filter(x=>x.success).length,
      safetyFailures:zeroFailures,targetSwitches:targetSwitchesZero,
      targetDistanceMeasured:sum(zero,'targetDistanceMeasured'),
      targetDistanceDecreases:sum(zero,'targetDistanceDecreases'),
      predictionMismatches:zeroPredictionMismatches},
    oneCost:{meanActions:mean(one),successes:one.filter(x=>x.success).length,
      safetyFailures:oneFailures,targetSwitches:targetSwitchesOne,
      targetDistanceMeasured:sum(one,'targetDistanceMeasured'),
      targetDistanceDecreases:sum(one,'targetDistanceDecreases'),
      predictionMismatches:onePredictionMismatches},
    pairedActionComparison:{costOneWins,ties,costZeroWins,meanActionsSavedByCostOne:meanSaved,
      costOneBeatsCostZero:costOneWins>costZeroWins},
    bfsMeanActions:oneCost.validation.conventionalBaseline.meanActions,
    costOneBfsGap:mean(one)-oneCost.validation.conventionalBaseline.meanActions,
    outcomeRegressions,zeroSafetyFailures:zeroFailures,oneSafetyFailures:oneFailures,
    predictionMismatchRegression:zeroPredictionMismatches!==null&&onePredictionMismatches!==null
      ? onePredictionMismatches>zeroPredictionMismatches : null,
    targetSwitchesReduced:targetSwitchesOne<targetSwitchesZero,
    decision:oneFailures===0&&outcomeRegressions===0&&
      (zeroPredictionMismatches===null||onePredictionMismatches<=zeroPredictionMismatches)&&
      costOneWins>costZeroWins&&meanSaved>0&&targetSwitchesOne<targetSwitchesZero
      ? 'candidate benefit observed in this paired batch; independent replication required'
      : 'no promotion: target-continuity benefit not established in this paired batch'
  };
}
